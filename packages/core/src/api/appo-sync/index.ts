/*
This file is part of Appojournal, a fork of the Notesnook project
(https://notesnook.com/).

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <http://www.gnu.org/licenses/>.
*/

/*
Optional, end-to-end encrypted online sync against the Appojournal sync
server (servers/sync). Every item is encrypted on the device with a random
data key before it is sent, together with its type, so the server only sees
opaque blobs under hashed ids.
*/

import { Mutex } from "async-mutex";
import { Cipher } from "@notesnook/crypto";
import Database from "../index.js";
import {
  CURRENT_DATABASE_VERSION,
  EVENTS,
  sendSyncProgressEvent
} from "../../common.js";
import { logger } from "../../logger.js";
import { AppoMerger } from "./merger.js";
import { textHash } from "../../utils/html-merge.js";
import { mergeRemoteItems } from "../sync/index.js";
import { AutoSync } from "../sync/auto-sync.js";
import { SYNC_ITEM_TYPES, SyncableItemType } from "../sync/types.js";
import {
  createItemIdHasher,
  createKeyBundle,
  dataKeyToSerialized,
  deriveAccountKeys,
  deriveRecoveryKeys,
  generateDataKey,
  generateRecoveryKey,
  openKeyBundle,
  rewrapKeyBundle,
  toBase64,
  randomBytes,
  UserKeyPair,
  generateUserKeyPair,
  sealTo,
  openSealed,
  securityCode
} from "./keys.js";

export type AppoSyncState = {
  username: string;
  token: string;
  dataKey: string;
  /** Last server sequence number merged on this device. */
  seq: number;
  /** Push every item on the next sync (after signing in). */
  pushAll?: boolean;
  /**
   * Which online journal of the account this local journal is. Undefined
   * means the account's first journal ("main").
   */
  space?: string;
  /** For a journal someone else shares with you: the owner's e-mail. */
  owner?: string;
  /**
   * The journal's own key: shared journals and new journals have one.
   * Without it, the account's data key is used (older journals).
   */
  journalKey?: string;
  /** Which key of the journal this device has (it changes on re-keying). */
  epoch?: number;
  /** "read" for a journal shared with you read-only. */
  role?: "read" | "write";
  /** The owner revoked this share. Keep the device copy read-only. */
  accessRevoked?: boolean;
  /** The account's key pair for sharing. */
  keyPair?: UserKeyPair;
};

/** A journal someone shares with this account (or an invite to one). */
export type SharedJournal = {
  owner: string;
  space: string;
  name: string;
  role: "read" | "write";
  status: "pending" | "accepted";
  journalKey: string;
  epoch: number;
  /** The owner's security code, to compare with them. */
  ownerCode: string;
};

/** Someone a journal is shared with. */
export type JournalMember = {
  email: string;
  role: "read" | "write";
  status: "pending" | "accepted";
  code: string;
};

/** One journal (.appo) stored online in the account. */
export type OnlineJournal = {
  id: string;
  name: string;
  createdAt: number;
  /** What the server holds for this journal. */
  items?: number;
  bytes?: number;
  /** When something was last saved to it on the server. */
  updatedAt?: number;
};

type SpaceMeta = { name?: string; key?: string };
type SpaceRow = {
  id: string;
  meta: string | null;
  createdAt: number;
  items?: number;
  bytes?: number;
  updatedAt?: number;
  epoch?: number;
};

const contentKey = (state: AppoSyncState) => state.journalKey ?? state.dataKey;

export type AppoSyncOptions = {
  type: "full" | "fetch" | "send";
  force?: boolean;
};

export class AppoSyncError extends Error {
  constructor(message: string, public code: string, public status: number) {
    super(message);
  }
}

const STATE_KEY = "appoSync";
const PUSH_BATCH = 100;
const PULL_LIMIT = 500;
/** How often to check for changes from other devices while the app is open. */
const LIVE_INTERVAL = 3 * 1000;
/** A full check (with list refresh) at least this often. */
const FETCH_INTERVAL = 60 * 1000;
const HISTORY_KEY = "appoSyncHistory:";
/** Recent versions of each note's text kept for merging. */
const HISTORY_SIZE = 20;

/**
 * `a`: for note text, hashes of the earlier versions it was written on top
 * of, newest first, so the receiving device can find a version both devices
 * had and merge from there.
 */
type Payload = { t: SyncableItemType; v: number; d: string; a?: string[] };
type HistoryEntry = { h: string; t: string };

function plainText(json: string) {
  const item = JSON.parse(json) as {
    id: string;
    type?: string;
    deleted?: boolean;
    locked?: boolean;
    data?: unknown;
  };
  const text =
    !item.deleted &&
    item.type === "tiptap" &&
    !item.locked &&
    typeof item.data === "string"
      ? item.data
      : undefined;
  return { id: item.id, text };
}

export class AppoSync {
  private readonly logger = logger.scope("AppoSync");
  private readonly mutex = new Mutex();
  private readonly merger: AppoMerger;
  private readonly autoSync: AutoSync;
  private fetchTimer?: ReturnType<typeof setInterval>;
  private liveTimer?: ReturnType<typeof setInterval>;
  private polling = false;
  private onVisible = () => {
    if (globalThis.document?.visibilityState === "visible") this.poll();
  };
  private state?: AppoSyncState | null;

  constructor(private readonly db: Database) {
    this.merger = new AppoMerger(db);
    this.autoSync = new AutoSync(db, 1000);
  }

  /** Only for tests and self-hosting setups; normally unset. */
  serverOrigin?: string;

  /** The server lives on the same origin as the app, under /api. */
  get baseUrl() {
    return `${this.serverOrigin ?? globalThis.location?.origin ?? ""}/api`;
  }

  async getState(): Promise<AppoSyncState | undefined> {
    if (this.state === undefined)
      this.state = (await this.db.kv().read(STATE_KEY)) || null;
    return this.state || undefined;
  }

  private revokedToken?: string;

  private async setState(state: AppoSyncState | null) {
    if (state?.token && state.token === this.revokedToken)
      state = { ...state, token: "" };
    this.state = state;
    if (state) await this.db.kv().write(STATE_KEY, state);
    else await this.db.kv().delete(STATE_KEY);
  }

  async isLoggedIn() {
    const state = await this.getState();
    return !!state?.token;
  }

  /** Whether this server offers online sync at all. */
  /**
   * Sends a verification code to `email`. Returns false when this server
   * does not verify e-mail addresses (then no code is needed).
   */
  async sendEmailCode(email: string) {
    const { required } = await this.request<{ required: boolean }>(
      "POST",
      "/auth/email-code",
      { email: normalizeEmail(email) }
    );
    return required;
  }

  async isAvailable() {
    try {
      const res = await fetch(`${this.baseUrl}/health`);
      if (!res.ok) return false;
      const data = await res.json();
      return !!data?.sync;
    } catch {
      return false;
    }
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    token?: string,
    signal?: AbortSignal
  ): Promise<T> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers["Authorization"] = `Bearer ${token}`;
    let res: Response;
    try {
      res = await fetch(this.baseUrl + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
        credentials: "omit",
        signal
      });
    } catch {
      throw new AppoSyncError(
        "Could not reach the sync server. Check your connection.",
        "offline",
        0
      );
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 403 && data?.error === "not_shared")
        await this.markShareRevoked();
      if (res.status === 401 && token) {
        await this.onSessionExpired();
        throw new AppoSyncError(
          "Your online session ended. Sign in again in Settings > Online sync.",
          "session_expired",
          401
        );
      }
      throw new AppoSyncError(
        data?.message || `Sync server error (${res.status})`,
        data?.error || "error",
        res.status
      );
    }
    return data as T;
  }

  private async onSessionExpired() {
    const state = await this.getState();
    if (state) await this.setState({ ...state, token: "" });
    this.stopTimers();
  }

  private async markShareRevoked() {
    const state = await this.getState();
    if (!state?.owner || state.accessRevoked) return;
    await this.setState({ ...state, role: "read", accessRevoked: true });
    this.stopTimers();
    this.db.eventManager.publish(EVENTS.syncCompleted);
  }

  private async accountKeys(username: string, password: string) {
    const { salt } = await this.request<{ salt: string }>(
      "GET",
      `/auth/params?username=${encodeURIComponent(username)}`
    );
    return deriveAccountKeys(this.db.storage(), username, password, salt);
  }

  /**
   * Creates an online account and starts syncing. Returns the recovery key,
   * which must be shown to the user once: it is the only way back in if the
   * password is lost.
   */
  async signup(
    username: string,
    password: string,
    emailCode?: string,
    /** From the admin's first access with the temporary password. */
    setupToken?: string,
    startSync = true
  ) {
    if (!startSync) this.stopTimers();
    username = normalizeEmail(username);
    const storage = this.db.storage();
    const salt = toBase64(randomBytes(16));
    const keys = await deriveAccountKeys(storage, username, password, salt);
    const recoveryKey = generateRecoveryKey();
    const recovery = await deriveRecoveryKeys(recoveryKey);
    const dataKey = generateDataKey();
    const keyBundle = await createKeyBundle(
      storage,
      dataKey,
      keys.encKey,
      recovery.encKey
    );
    const { token, pending } = await this.request<{
      token?: string;
      pending?: boolean;
    }>("POST", "/auth/register", {
      username,
      salt,
      authKey: keys.authKey,
      recoveryAuthKey: recovery.authKey,
      keyBundle,
      emailCode,
      setupToken
    });
    if (pending) return { recoveryKey, pending: true };
    if (!token) throw new Error("Sessione mancante");
    await this.setState({ username, token, dataKey, seq: 0, pushAll: true });
    await this.ensureKeyPair();
    if (startSync) this.startTimers();
    return { recoveryKey, pending: false };
  }

  /** Install credentials already verified on the device's access screen. */
  async acceptAuthenticatedSession(session: AppoSyncState) {
    this.stopTimers();
    const previous = await this.getState();
    if (previous && previous.username !== session.username)
      throw new AppoSyncError(
        "Accedi con l'account associato al quaderno.",
        "wrong_account",
        403
      );
    await this.setState(
      previous
        ? { ...previous, token: session.token, dataKey: session.dataKey }
        : session
    );
    await this.ensureKeyPair();
  }

  /** Signs in to an existing account on this device. */
  async login(username: string, password: string, startSync = true) {
    if (!startSync) this.stopTimers();
    username = normalizeUsername(username);
    const previous = await this.getState();
    if (previous && !previous.token && previous.username !== username)
      throw new AppoSyncError(
        "Sign in with the account linked to this journal.",
        "wrong_account",
        403
      );
    const keys = await this.accountKeys(username, password);
    const { token, keyBundle } = await this.request<{
      token: string;
      keyBundle: string;
    }>("POST", "/auth/login", { username, authKey: keys.authKey });
    const { dataKey } = await openKeyBundle(
      this.db.storage(),
      keyBundle,
      keys.encKey,
      "password"
    );
    await this.setState(
      previous && !previous.token && previous.username === username
        ? { ...previous, token, dataKey }
        : { username, token, dataKey, seq: 0, pushAll: true }
    );
    await this.ensureKeyPair();
    if (startSync) this.startTimers();
  }

  /**
   * Signs in with the recovery key and sets a new password. The recovery
   * key stays valid.
   */
  async recover(
    username: string,
    recoveryKey: string,
    newPassword: string,
    startSync = true
  ) {
    if (!startSync) this.stopTimers();
    username = normalizeUsername(username);
    const storage = this.db.storage();
    const recovery = await deriveRecoveryKeys(recoveryKey);
    const { token, keyBundle } = await this.request<{
      token: string;
      keyBundle: string;
    }>("POST", "/auth/recover", {
      username,
      recoveryAuthKey: recovery.authKey
    });
    const { dataKey } = await openKeyBundle(
      storage,
      keyBundle,
      recovery.encKey,
      "recovery"
    );
    const newSalt = toBase64(randomBytes(16));
    const keys = await deriveAccountKeys(
      storage,
      username,
      newPassword,
      newSalt
    );
    await this.request(
      "PUT",
      "/account/password",
      {
        recoveryAuthKey: recovery.authKey,
        newSalt,
        newAuthKey: keys.authKey,
        newKeyBundle: await rewrapKeyBundle(
          storage,
          keyBundle,
          dataKey,
          keys.encKey
        )
      },
      token
    );
    await this.setState({ username, token, dataKey, seq: 0, pushAll: true });
    await this.ensureKeyPair();
    if (startSync) this.startTimers();
  }

  /** Changes the password. Other devices are signed out. */
  async changePassword(oldPassword: string, newPassword: string) {
    const state = await this.requireState();
    const storage = this.db.storage();
    const oldKeys = await this.accountKeys(state.username, oldPassword);
    const { keyBundle } = await this.request<{ keyBundle: string }>(
      "GET",
      "/account",
      undefined,
      state.token
    );
    // Proves the old password locally before touching the server.
    await openKeyBundle(storage, keyBundle, oldKeys.encKey, "password").catch(
      () => {
        throw new AppoSyncError("Wrong password", "wrong_password", 403);
      }
    );
    const newSalt = toBase64(randomBytes(16));
    const keys = await deriveAccountKeys(
      storage,
      state.username,
      newPassword,
      newSalt
    );
    await this.request(
      "PUT",
      "/account/password",
      {
        authKey: oldKeys.authKey,
        newSalt,
        newAuthKey: keys.authKey,
        newKeyBundle: await rewrapKeyBundle(
          storage,
          keyBundle,
          state.dataKey,
          keys.encKey
        )
      },
      state.token
    );
  }

  /**
   * Changes the account name to an e-mail address. The keys depend on the
   * name, so the device makes new ones from the same password.
   */
  async changeEmail(password: string, email: string, emailCode?: string) {
    const state = await this.requireState();
    const newName = normalizeEmail(email);
    const storage = this.db.storage();
    const oldKeys = await this.accountKeys(state.username, password);
    const { keyBundle } = await this.request<{ keyBundle: string }>(
      "GET",
      "/account",
      undefined,
      state.token
    );
    await openKeyBundle(storage, keyBundle, oldKeys.encKey, "password").catch(
      () => {
        throw new AppoSyncError("Wrong password", "wrong_password", 403);
      }
    );
    const newSalt = toBase64(randomBytes(16));
    const keys = await deriveAccountKeys(storage, newName, password, newSalt);
    await this.request(
      "PUT",
      "/account/password",
      {
        authKey: oldKeys.authKey,
        newUsername: newName,
        emailCode,
        newSalt,
        newAuthKey: keys.authKey,
        newKeyBundle: await rewrapKeyBundle(
          storage,
          keyBundle,
          state.dataKey,
          keys.encKey
        )
      },
      state.token
    );
    await this.setState({ ...(await this.requireState()), username: newName });
    return newName;
  }

  /** Picks up a new account name (changed on another device or journal). */
  async refreshAccountName() {
    const state = await this.requireState();
    const { username } = await this.account();
    if (username && username !== state.username)
      await this.setState({ ...(await this.requireState()), username });
    return username;
  }

  async account() {
    const state = await this.requireState();
    return this.request<{
      username: string;
      createdAt: number;
      hasRecoveryKey: boolean;
      usage: { bytes: number; quota: number };
      isAdmin?: boolean;
    }>("GET", "/account", undefined, state.token);
  }

  /** Admin only: every account, with what it stores (never its content). */
  async adminListUsers() {
    const state = await this.requireState();
    const { users } = await this.request<{
      users: {
        id: number;
        status: "pending" | "active" | "suspended";
        email: string;
        createdAt: number;
        bytes: number;
        journals: number;
        shares: number;
        isAdmin: boolean;
      }[];
    }>("GET", "/admin/users", undefined, state.token);
    return users;
  }

  async adminSetAccess(id: number, enabled: boolean) {
    const state = await this.requireState();
    await this.request("PUT", "/admin/users", { id, enabled }, state.token);
  }

  /** Admin only: deletes an account and everything it stored. */
  async adminDeleteUser(email: string) {
    const state = await this.requireState();
    await this.request(
      "DELETE",
      `/admin/users?email=${encodeURIComponent(email)}`,
      undefined,
      state.token
    );
  }

  /** Revoke the online session while retaining the encrypted journal and its link. */
  async endOnlineSession() {
    const state = await this.getState();
    this.stopTimers();
    if (!state?.token) return;
    const token = state.token;
    this.revokedToken = token;
    await this.setState({ ...state, token: "" });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    try {
      await this.request("POST", "/auth/logout", {}, token, controller.signal);
    } catch (e) {
      this.logger.error(
        e,
        "Online logout could not be confirmed by the server."
      );
    } finally {
      clearTimeout(timeout);
    }
    // A completing sync must not restore an already closed session.
    const current = await this.getState();
    if (current?.token === token)
      await this.setState({ ...current, token: "" });
  }

  /**
   * Goes back to local-only. Notes stay on this device; the online copy is
   * kept unless the account is deleted.
   */
  async logout() {
    const state = await this.getState();
    this.stopTimers();
    if (state?.token)
      await this.request("POST", "/auth/logout", {}, state.token).catch((e) =>
        this.logger.error(e, "Logout request failed")
      );
    await this.setState(null);
  }

  /** Deletes the online account and everything stored on the server. */
  async deleteAccount(password: string) {
    const state = await this.requireState();
    const keys = await this.accountKeys(state.username, password);
    await this.request(
      "DELETE",
      "/account",
      { authKey: keys.authKey },
      state.token
    );
    this.stopTimers();
    await this.setState(null);
  }

  private async requireState() {
    const state = await this.getState();
    if (!state?.token)
      throw new AppoSyncError("Not signed in.", "unauthorized", 401);
    return state;
  }

  /** Starts automatic syncing after changes and a regular check for news. */
  startTimers() {
    if (this.fetchTimer) return;
    this.autoSync.start();
    this.fetchTimer = setInterval(() => {
      if (globalThis.document?.visibilityState === "hidden") return;
      this.db.eventManager.publish(EVENTS.databaseSyncRequested, true, false);
    }, FETCH_INTERVAL);
    this.liveTimer = setInterval(() => this.poll(), LIVE_INTERVAL);
    globalThis.document?.addEventListener("visibilitychange", this.onVisible);
  }

  stopTimers() {
    this.autoSync.stop();
    if (this.fetchTimer) clearInterval(this.fetchTimer);
    if (this.liveTimer) clearInterval(this.liveTimer);
    this.fetchTimer = undefined;
    this.liveTimer = undefined;
    globalThis.document?.removeEventListener(
      "visibilitychange",
      this.onVisible
    );
  }

  /**
   * Quick check for changes from other devices, every few seconds while the
   * app is visible. Changes reach an open note right away; when anything
   * arrived, a normal sync follows to refresh the lists.
   */
  async poll() {
    if (this.polling || this.mutex.isLocked()) return;
    if (globalThis.document?.visibilityState === "hidden") return;
    if (!(await this.isLoggedIn())) return;
    this.polling = true;
    try {
      // Quiet: progress events would show the app as "syncing" for good.
      const received = await this.mutex.runExclusive(() =>
        this.withCurrentKey(async () => {
          const before = await this.requireState();
          const count = await this.pull(true);
          const after = await this.requireState();
          if (before.role !== after.role)
            this.db.eventManager.publish(EVENTS.syncCompleted);
          return count;
        })
      );
      if (received > 0)
        this.db.eventManager.publish(EVENTS.databaseSyncRequested, true, false);
    } catch (e) {
      logger.error(e, "Live sync check failed.");
    } finally {
      this.polling = false;
    }
  }

  /** Recent versions of a note's text, oldest first. */
  private async history(id: string): Promise<HistoryEntry[]> {
    const entries = await this.db.config().getItem(HISTORY_KEY + id);
    return Array.isArray(entries) ? (entries as HistoryEntry[]) : [];
  }

  /** Remembers versions of note text that the server has, for later merges. */
  private async remember(items: string[]) {
    const config = this.db.config();
    for (const json of items) {
      const { id, text } = plainText(json);
      if (text === undefined) {
        await config.removeItem(HISTORY_KEY + id);
        continue;
      }
      const h = textHash(text);
      const entries = (await this.history(id)).filter((e) => e.h !== h);
      entries.push({ h, t: text });
      await config.setItem(HISTORY_KEY + id, entries.slice(-HISTORY_SIZE));
    }
  }

  private async loadHistory(ids: string[], parents: Map<string, string[]>) {
    this.merger.history.clear();
    this.merger.parents = parents;
    for (const id of ids) {
      const entries = await this.history(id);
      if (entries.length) this.merger.history.set(id, entries);
    }
  }

  /** Runs one sync. Returns false when not signed in. */
  async sync(options: AppoSyncOptions) {
    if (!(await this.isLoggedIn())) return false;
    if ((await this.getState())?.accessRevoked) return false;
    return this.mutex.runExclusive(async () => {
      this.startTimers();
      // A shared journal's permission can change at any time.
      const current = await this.requireState();
      if (current.owner && options.type === "full")
        await this.refreshJournalKey();
      await this.withCurrentKey(async () => {
        if (options.type === "full" || options.type === "fetch")
          await this.pull();
        const state = await this.requireState();
        if (
          (options.type === "full" || options.type === "send") &&
          state.role !== "read"
        )
          await this.push(options.force);
      });

      await this.db.trash.cleanup();
      await this.db.setLastSynced(Date.now());
      this.db.eventManager.publish(EVENTS.syncCompleted);
      return true;
    });
  }

  private spaceQuery(state: AppoSyncState) {
    let q = state.space ? `&space=${encodeURIComponent(state.space)}` : "";
    if (state.owner) q += `&owner=${encodeURIComponent(state.owner)}`;
    if (state.epoch !== undefined) q += `&epoch=${state.epoch}`;
    return q;
  }

  /**
   * Runs `work` with the journal's current key. A device that has not
   * looked up the key yet, or whose key was replaced (the server answers
   * "journal_rekeyed"), fetches it first and downloads again from the start.
   */
  private async withCurrentKey<T>(work: () => Promise<T>): Promise<T> {
    if ((await this.requireState()).epoch === undefined)
      await this.refreshJournalKey();
    try {
      return await work();
    } catch (e) {
      if (!(e instanceof AppoSyncError) || e.code !== "journal_rekeyed")
        throw e;
      await this.refreshJournalKey();
      return work();
    }
  }

  private async refreshJournalKey() {
    const state = await this.requireState();
    if (state.owner) {
      const share = (await this.listShares()).find(
        (s) =>
          s.owner === state.owner &&
          s.space === (state.space ?? "main") &&
          s.status === "accepted"
      );
      if (!share) {
        await this.markShareRevoked();
        throw new AppoSyncError(
          "This journal is no longer shared with you.",
          "not_shared",
          403
        );
      }
      const changed =
        share.journalKey !== state.journalKey || share.epoch !== state.epoch;
      await this.setState({
        ...(await this.requireState()),
        journalKey: share.journalKey,
        epoch: share.epoch,
        role: share.role,
        ...(changed ? { seq: 0 } : {})
      });
      return;
    }
    const id = state.space ?? "main";
    const row = (await this.spaceRows()).find((r) => r.id === id);
    const meta: SpaceMeta = row ? await this.readMeta(row) : {};
    const epoch = row?.epoch ?? 0;
    const changed =
      meta.key !== state.journalKey ||
      (state.epoch !== undefined && state.epoch !== epoch);
    await this.setState({
      ...(await this.requireState()),
      journalKey: meta.key,
      epoch,
      ...(changed ? { seq: 0 } : {})
    });
  }

  private async spaceRows() {
    const state = await this.requireState();
    const { spaces } = await this.request<{ spaces: SpaceRow[] }>(
      "GET",
      "/spaces",
      undefined,
      state.token
    );
    return spaces;
  }

  private async readMeta(row: SpaceRow): Promise<SpaceMeta> {
    if (!row.meta) return {};
    const state = await this.requireState();
    return JSON.parse(
      await this.db
        .storage()
        .decrypt(
          dataKeyToSerialized(state.dataKey),
          JSON.parse(row.meta) as Cipher<"base64">
        )
    ) as SpaceMeta;
  }

  private async writeMeta(id: string, meta: SpaceMeta) {
    const state = await this.requireState();
    const cipher = await this.db
      .storage()
      .encrypt(dataKeyToSerialized(state.dataKey), JSON.stringify(meta));
    await this.request(
      "PUT",
      `/spaces/${encodeURIComponent(id)}`,
      { meta: JSON.stringify(cipher) },
      state.token
    );
  }

  /** Lists the journals stored online in this account. */
  async listJournals(): Promise<OnlineJournal[]> {
    const journals: OnlineJournal[] = [];
    for (const space of await this.spaceRows()) {
      try {
        const meta = await this.readMeta(space);
        journals.push({
          id: space.id,
          name: meta.name || "Journal",
          createdAt: space.createdAt,
          items: space.items,
          bytes: space.bytes,
          updatedAt: space.updatedAt
        });
      } catch (e) {
        this.logger.error(e, "Could not read journal details", {
          id: space.id
        });
      }
    }
    // Accounts made before journals had names: the first journal exists
    // even without details.
    if (!journals.some((j) => j.id === "main"))
      journals.unshift({ id: "main", name: "Journal", createdAt: 0 });
    return journals;
  }

  /** Saves the (encrypted) name of an online journal of this account. */
  async saveJournalName(name: string, space?: string) {
    const state = await this.requireState();
    if (state.owner && space === undefined) return; // someone else's journal
    const id = space ?? state.space ?? "main";
    const row = (await this.spaceRows()).find((r) => r.id === id);
    const meta = row
      ? await this.readMeta(row).catch((): SpaceMeta => ({}))
      : {};
    await this.writeMeta(id, { ...meta, name });
  }

  /** Creates a new, empty online journal in the account. Returns its id. */
  async createJournal(name: string) {
    const id = toBase64(randomBytes(12))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    // New journals get their own key, so they can be shared as they are.
    await this.writeMeta(id, { name, key: generateDataKey() });
    return id;
  }

  /**
   * Makes this local journal the online journal `id` of the account. Its
   * notes are merged with the online ones on the next sync.
   */
  async useJournal(id: string) {
    const state = await this.requireState();
    await this.setState({
      ...state,
      space: id === "main" ? undefined : id,
      owner: undefined,
      role: undefined,
      journalKey: undefined,
      epoch: undefined,
      seq: 0,
      pushAll: true
    });
    await this.refreshJournalKey();
  }

  /** Deletes an online journal and everything in it from the server. */
  async deleteJournal(id: string, password: string) {
    const state = await this.requireState();
    const keys = await this.accountKeys(state.username, password);
    await this.request(
      "DELETE",
      `/spaces/${encodeURIComponent(id)}`,
      { authKey: keys.authKey },
      state.token
    );
  }

  /**
   * The signed-in session, to hand over to another local journal of the
   * same account (it stays encrypted in the device's key store).
   */
  async exportSession(): Promise<AppoSyncState> {
    const { username, token, dataKey, keyPair } = await this.requireState();
    // The account only: which journal, and its key, is up to the receiver.
    return { username, token, dataKey, keyPair, seq: 0 };
  }

  /**
   * Uses a session of another journal on this device. With `copyOnly`, the
   * journal only downloads (nothing is sent), for a copy of the server's
   * version: call `detach` once it is downloaded.
   */
  async importSession(state: AppoSyncState, copyOnly = false) {
    await this.setState({ ...state, seq: 0, pushAll: !copyOnly });
    if (!copyOnly) this.startTimers();
  }

  /**
   * Stops syncing this journal without signing out, so the session that
   * other journals on this device use stays valid. The notes stay here.
   */
  async detach() {
    this.stopTimers();
    await this.setState(null);
  }

  /* ---------------------------- Sharing ---------------------------- */

  /** Makes sure the account has its key pair (older accounts get one now). */
  async ensureKeyPair(): Promise<UserKeyPair> {
    const state = await this.requireState();
    if (state.keyPair) return state.keyPair;
    const key = dataKeyToSerialized(state.dataKey);
    const storage = this.db.storage();
    const read = () =>
      this.request<{ publicKey?: string; privateKeyBox?: string }>(
        "GET",
        "/account",
        undefined,
        state.token
      );
    let account = await read();
    if (!account.publicKey || !account.privateKeyBox) {
      const pair = await generateUserKeyPair();
      const box = await storage.encrypt(key, pair.privateKey);
      await this.request(
        "PUT",
        "/account/keys",
        { publicKey: pair.publicKey, privateKeyBox: JSON.stringify(box) },
        state.token
      ).catch((e) => {
        // Another device was faster: use its keys.
        if (!(e instanceof AppoSyncError) || e.status !== 409) throw e;
      });
      account = await read();
    }
    const keyPair = {
      publicKey: account.publicKey!,
      privateKey: await storage.decrypt(
        key,
        JSON.parse(account.privateKeyBox!) as Cipher<"base64">
      )
    };
    await this.setState({ ...(await this.requireState()), keyPair });
    return keyPair;
  }

  /** This account's security code, for others to compare. */
  async mySecurityCode() {
    return securityCode((await this.ensureKeyPair()).publicKey);
  }

  /** Journals other accounts share with this one, invites included. */
  async listShares(): Promise<SharedJournal[]> {
    const state = await this.requireState();
    const pair = await this.ensureKeyPair();
    const { shares } = await this.request<{
      shares: {
        owner: string;
        ownerKey: string | null;
        space: string;
        role: "read" | "write";
        status: "pending" | "accepted";
        keyBox: string;
        epoch: number;
      }[];
    }>("GET", "/shares", undefined, state.token);
    const list: SharedJournal[] = [];
    for (const share of shares) {
      try {
        const box = JSON.parse(await openSealed(pair, share.keyBox)) as {
          key: string;
          name?: string;
        };
        list.push({
          owner: share.owner,
          space: share.space,
          name: box.name || "Journal",
          role: share.role,
          status: share.status,
          journalKey: box.key,
          epoch: share.epoch,
          ownerCode: share.ownerKey ? await securityCode(share.ownerKey) : ""
        });
      } catch (e) {
        this.logger.error(e, "Could not open a shared journal's key", {
          owner: share.owner
        });
      }
    }
    return list;
  }

  async acceptShare(owner: string, space: string) {
    const state = await this.requireState();
    await this.request("POST", "/shares/accept", { owner, space }, state.token);
  }

  /** Declines an invite, or stops using a journal shared with you. */
  async leaveShare(owner: string, space: string) {
    const state = await this.requireState();
    await this.request("POST", "/shares/leave", { owner, space }, state.token);
  }

  /** The session for a journal someone shares with this account. */
  async sharedSession(share: SharedJournal): Promise<AppoSyncState> {
    return {
      ...(await this.exportSession()),
      owner: share.owner,
      space: share.space === "main" ? undefined : share.space,
      journalKey: share.journalKey,
      epoch: share.epoch,
      role: share.role
    };
  }

  /** Finds an account to invite, with its security code. */
  async findAccount(email: string) {
    const state = await this.requireState();
    const found = await this.request<{ username: string; publicKey: string }>(
      "GET",
      `/users/key?email=${encodeURIComponent(email.trim().toLowerCase())}`,
      undefined,
      state.token
    );
    return {
      email: found.username,
      publicKey: found.publicKey,
      code: await securityCode(found.publicKey)
    };
  }

  private ownJournalId(state: AppoSyncState) {
    if (state.owner)
      throw new AppoSyncError(
        "Only the owner can share this journal.",
        "not_owner",
        403
      );
    return state.space ?? "main";
  }

  /**
   * Gives the open journal a new key of its own: the server copy is
   * replaced by one encrypted with the new key, and the other devices and
   * members fetch the key on their next sync. Used before sharing an older
   * journal, and after removing someone.
   */
  private async rekey(name: string) {
    // Prima di ricifrare, incorpora le modifiche già presenti sul server.
    // Un errore di rete interrompe l'operazione prima del reset.
    await this.withCurrentKey(() => this.pull());
    const state = await this.requireState();
    const id = this.ownJournalId(state);
    const journalKey = generateDataKey();
    const row = (await this.spaceRows()).find((r) => r.id === id);
    const meta = row
      ? await this.readMeta(row).catch((): SpaceMeta => ({}))
      : {};
    // The journal needs its details on the server before it can be reset.
    if (!row || !row.meta)
      await this.writeMeta(id, { ...meta, name: meta.name || name });
    const { epoch } = await this.request<{ epoch: number }>(
      "POST",
      `/spaces/${encodeURIComponent(id)}/reset`,
      { seq: state.seq, epoch: state.epoch ?? 0 },
      state.token
    );
    await this.writeMeta(id, {
      ...meta,
      name: meta.name || name,
      key: journalKey
    });
    await this.setState({
      ...(await this.requireState()),
      journalKey,
      epoch,
      seq: 0,
      pushAll: true
    });
    await this.withCurrentKey(() => this.push(true));
    await this.setState({ ...(await this.requireState()), pushAll: false });
    return journalKey;
  }

  private async seal(publicKey: string, journalKey: string, name: string) {
    return sealTo(publicKey, JSON.stringify({ key: journalKey, name }));
  }

  /** People the open journal is shared with. */
  async listMembers(): Promise<JournalMember[]> {
    const state = await this.requireState();
    const id = this.ownJournalId(state);
    const { members } = await this.request<{
      members: {
        email: string;
        publicKey: string | null;
        role: "read" | "write";
        status: "pending" | "accepted";
      }[];
    }>(
      "GET",
      `/spaces/${encodeURIComponent(id)}/shares`,
      undefined,
      state.token
    ).catch((e) => {
      if (e instanceof AppoSyncError && e.status === 404)
        return { members: [] };
      throw e;
    });
    return Promise.all(
      members.map(async (m) => ({
        email: m.email,
        role: m.role,
        status: m.status,
        code: m.publicKey ? await securityCode(m.publicKey) : ""
      }))
    );
  }

  /**
   * Shares the open journal with an account (found with `findAccount`), or
   * changes their permission. The journal's key is sealed to their key.
   */
  async shareJournal(
    account: { email: string; publicKey: string },
    role: "read" | "write",
    name: string
  ) {
    return this.mutex.runExclusive(async () => {
      const state = await this.requireState();
      const id = this.ownJournalId(state);
      const journalKey = state.journalKey ?? (await this.rekey(name));
      await this.request(
        "POST",
        `/spaces/${encodeURIComponent(id)}/shares`,
        {
          email: account.email,
          role,
          keyBox: await this.seal(account.publicKey, journalKey, name)
        },
        state.token
      );
    });
  }

  /**
   * Stops sharing the open journal with someone. The journal then gets a
   * new key, so what is written from now on stays out of their reach.
   */
  async removeMember(email: string, name: string) {
    return this.mutex.runExclusive(async () => {
      const state = await this.requireState();
      const id = this.ownJournalId(state);
      await this.request(
        "DELETE",
        `/spaces/${encodeURIComponent(id)}/shares?email=${encodeURIComponent(
          email
        )}`,
        undefined,
        state.token
      );
      const { members } = await this.request<{
        members: {
          email: string;
          publicKey: string | null;
          role: "read" | "write";
        }[];
      }>(
        "GET",
        `/spaces/${encodeURIComponent(id)}/shares`,
        undefined,
        state.token
      );
      const journalKey = await this.rekey(name);
      for (const m of members) {
        if (!m.publicKey) continue;
        await this.request(
          "POST",
          `/spaces/${encodeURIComponent(id)}/shares`,
          {
            email: m.email,
            role: m.role,
            keyBox: await this.seal(m.publicKey, journalKey, name)
          },
          state.token
        );
      }
    });
  }

  private async pull(quiet = false) {
    const state = await this.requireState();
    const key = dataKeyToSerialized(contentKey(state));
    let seq = state.seq;
    let received = 0;
    const conflicted: string[] = [];

    for (;;) {
      const page = await this.request<{
        items: { id: string; seq: number; data: string | null }[];
        seq: number;
        more: boolean;
        role?: "read" | "write";
      }>(
        "GET",
        `/sync/pull?since=${seq}&limit=${PULL_LIMIT}${this.spaceQuery(state)}`,
        undefined,
        state.token
      );
      if (state.owner && page.role && (await this.requireState()).role !== page.role)
        await this.setState({ ...(await this.requireState()), role: page.role });
      const ciphers = page.items
        .filter((i) => !!i.data)
        .map((i) => JSON.parse(i.data!) as Cipher<"base64">);

      if (ciphers.length) {
        const decrypted = await this.db.storage().decryptMulti(key, ciphers);
        const byType = new Map<
          SyncableItemType,
          {
            items: string[];
            ids: string[];
            versions: Map<string, number>;
            parents: Map<string, string[]>;
          }
        >();
        for (const text of decrypted) {
          const payload = JSON.parse(text) as Payload;
          const id = (JSON.parse(payload.d) as { id: string }).id;
          let group = byType.get(payload.t);
          if (!group) {
            group = {
              items: [],
              ids: [],
              versions: new Map(),
              parents: new Map()
            };
            byType.set(payload.t, group);
          }
          group.items.push(payload.d);
          group.ids.push(id);
          group.versions.set(id, payload.v);
          if (Array.isArray(payload.a)) group.parents.set(id, payload.a);
        }
        // Merge in a fixed order (settings and attachments before notes).
        for (const type of SYNC_ITEM_TYPES) {
          const group = byType.get(type);
          if (!group) continue;
          if (type === "content")
            await this.loadHistory(group.ids, group.parents);
          const merged = await mergeRemoteItems(
            this.db,
            this.merger,
            type,
            group.items,
            group.versions,
            group.ids
          );
          if (!merged) continue;
          if (type === "content") await this.remember(group.items);
          if (type === "note" || type === "content") {
            for (const item of merged) {
              this.db.eventManager.publish(EVENTS.syncItemMerged, item);
              if (!item?.deleted && item?.type === "tiptap" && item.conflicted)
                conflicted.push(item.noteId);
            }
          }
        }
        received += ciphers.length;
        if (!quiet)
          sendSyncProgressEvent(this.db.eventManager, "download", received);
      }

      seq = page.seq;
      await this.setState({ ...(await this.requireState()), seq });
      if (!page.more) break;
    }

    if (conflicted.length)
      await this.db
        .sql()
        .updateTable("notes")
        .where("id", "in", conflicted)
        .set({ conflicted: true })
        .execute();
    return received;
  }

  private async push(force?: boolean) {
    const state = await this.requireState();
    const storage = this.db.storage();
    const key = dataKeyToSerialized(contentKey(state));
    const hashId = await createItemIdHasher(contentKey(state), state.space);
    let sent = 0;

    for await (const batch of this.db.syncer.sync.collector.collectPlain(
      PUSH_BATCH,
      force || state.pushAll
    )) {
      const payloads = await Promise.all(
        batch.items.map(async (d) => {
          const payload: Payload = {
            t: batch.type,
            v: CURRENT_DATABASE_VERSION,
            d
          };
          if (batch.type === "content") {
            const { id, text } = plainText(d);
            if (text !== undefined)
              payload.a = (await this.history(id)).map((e) => e.h).reverse();
          }
          return JSON.stringify(payload);
        })
      );
      const ciphers = await storage.encryptMulti(key, payloads);
      const items = await Promise.all(
        batch.ids.map(async (id, i) => ({
          id: await hashId(batch.type, id),
          data: JSON.stringify(ciphers[i])
        }))
      );
      const current = await this.requireState();
      const { seq } = await this.request<{ seq: number }>(
        "POST",
        `/sync/push?${this.spaceQuery(state).slice(1)}`,
        { items },
        current.token
      );
      await batch.markSynced();
      if (batch.type === "content") await this.remember(batch.items);
      // If nobody else wrote in between, our own items need no pulling back.
      const unique = new Set(items.map((i) => i.id)).size;
      if (seq - unique === current.seq)
        await this.setState({ ...current, seq });

      sent += items.length;
      sendSyncProgressEvent(this.db.eventManager, "upload", sent);
    }

    if (state.pushAll)
      await this.setState({ ...(await this.requireState()), pushAll: false });
  }
}

export function normalizeEmail(value: string) {
  const email = value.trim().toLowerCase();
  if (
    email.length > 254 ||
    !/^[a-z0-9._%+-]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/.test(
      email
    )
  )
    throw new AppoSyncError(
      "Enter a valid e-mail address.",
      "invalid_email",
      400
    );
  return email;
}

/** An e-mail address, or the user name of an account made before e-mail. */
export function normalizeUsername(value: string) {
  const username = value.trim().toLowerCase();
  if (username.includes("@")) return normalizeEmail(username);
  if (!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(username))
    throw new AppoSyncError(
      "Enter the e-mail address of your account.",
      "invalid_username",
      400
    );
  return username;
}
