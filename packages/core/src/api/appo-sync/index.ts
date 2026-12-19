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
import Merger from "../sync/merger.js";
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
  randomBytes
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
};

/** One journal (.appo) stored online in the account. */
export type OnlineJournal = { id: string; name: string; createdAt: number };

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
const FETCH_INTERVAL = 60 * 1000;

type Payload = { t: SyncableItemType; v: number; d: string };

export class AppoSync {
  private readonly logger = logger.scope("AppoSync");
  private readonly mutex = new Mutex();
  private readonly merger: Merger;
  private readonly autoSync: AutoSync;
  private fetchTimer?: ReturnType<typeof setInterval>;
  private state?: AppoSyncState | null;

  constructor(private readonly db: Database) {
    this.merger = new Merger(db);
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

  private async setState(state: AppoSyncState | null) {
    this.state = state;
    if (state) await this.db.kv().write(STATE_KEY, state);
    else await this.db.kv().delete(STATE_KEY);
  }

  async isLoggedIn() {
    const state = await this.getState();
    return !!state?.token;
  }

  /** Whether this server offers online sync at all. */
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
    token?: string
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
        credentials: "omit"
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
  async signup(username: string, password: string) {
    username = normalizeUsername(username);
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
    const { token } = await this.request<{ token: string }>(
      "POST",
      "/auth/register",
      {
        username,
        salt,
        authKey: keys.authKey,
        recoveryAuthKey: recovery.authKey,
        keyBundle
      }
    );
    await this.setState({ username, token, dataKey, seq: 0, pushAll: true });
    this.startTimers();
    return { recoveryKey };
  }

  /** Signs in to an existing account on this device. */
  async login(username: string, password: string) {
    username = normalizeUsername(username);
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
    await this.setState({ username, token, dataKey, seq: 0, pushAll: true });
    this.startTimers();
  }

  /**
   * Signs in with the recovery key and sets a new password. The recovery
   * key stays valid.
   */
  async recover(username: string, recoveryKey: string, newPassword: string) {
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
    this.startTimers();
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

  async account() {
    const state = await this.requireState();
    return this.request<{
      username: string;
      createdAt: number;
      hasRecoveryKey: boolean;
      usage: { bytes: number; quota: number };
    }>("GET", "/account", undefined, state.token);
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
      this.db.eventManager.publish(EVENTS.databaseSyncRequested, true, false);
    }, FETCH_INTERVAL);
  }

  stopTimers() {
    this.autoSync.stop();
    if (this.fetchTimer) clearInterval(this.fetchTimer);
    this.fetchTimer = undefined;
  }

  /** Runs one sync. Returns false when not signed in. */
  async sync(options: AppoSyncOptions) {
    if (!(await this.isLoggedIn())) return false;
    return this.mutex.runExclusive(async () => {
      this.startTimers();
      if (options.type === "full" || options.type === "fetch")
        await this.pull();
      if (options.type === "full" || options.type === "send")
        await this.push(options.force);

      await this.db.trash.cleanup();
      await this.db.setLastSynced(Date.now());
      this.db.eventManager.publish(EVENTS.syncCompleted);
      return true;
    });
  }

  private spaceQuery(state: AppoSyncState) {
    return state.space ? `&space=${encodeURIComponent(state.space)}` : "";
  }

  /** Lists the journals stored online in this account. */
  async listJournals(): Promise<OnlineJournal[]> {
    const state = await this.requireState();
    const { spaces } = await this.request<{
      spaces: { id: string; meta: string; createdAt: number }[];
    }>("GET", "/spaces", undefined, state.token);
    const key = dataKeyToSerialized(state.dataKey);
    const journals: OnlineJournal[] = [];
    for (const space of spaces) {
      try {
        const meta = JSON.parse(
          await this.db
            .storage()
            .decrypt(key, JSON.parse(space.meta) as Cipher<"base64">)
        ) as { name?: string };
        journals.push({
          id: space.id,
          name: meta.name || "Journal",
          createdAt: space.createdAt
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

  /** Saves the (encrypted) name of an online journal. */
  async saveJournalName(name: string, space?: string) {
    const state = await this.requireState();
    const id = space ?? state.space ?? "main";
    const meta = await this.db
      .storage()
      .encrypt(dataKeyToSerialized(state.dataKey), JSON.stringify({ name }));
    await this.request(
      "PUT",
      `/spaces/${encodeURIComponent(id)}`,
      { meta: JSON.stringify(meta) },
      state.token
    );
  }

  /** Creates a new, empty online journal in the account. Returns its id. */
  async createJournal(name: string) {
    const id = toBase64(randomBytes(12))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    await this.saveJournalName(name, id);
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
      seq: 0,
      pushAll: true
    });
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
  async exportSession() {
    return this.requireState();
  }

  async importSession(state: AppoSyncState) {
    await this.setState({ ...state, seq: 0, pushAll: true });
    this.startTimers();
  }

  private async pull() {
    const state = await this.requireState();
    const key = dataKeyToSerialized(state.dataKey);
    let seq = state.seq;
    let received = 0;
    const conflicted: string[] = [];

    for (;;) {
      const page = await this.request<{
        items: { id: string; seq: number; data: string | null }[];
        seq: number;
        more: boolean;
      }>(
        "GET",
        `/sync/pull?since=${seq}&limit=${PULL_LIMIT}${this.spaceQuery(state)}`,
        undefined,
        state.token
      );
      const ciphers = page.items
        .filter((i) => !!i.data)
        .map((i) => JSON.parse(i.data!) as Cipher<"base64">);

      if (ciphers.length) {
        const decrypted = await this.db.storage().decryptMulti(key, ciphers);
        const byType = new Map<
          SyncableItemType,
          { items: string[]; ids: string[]; versions: Map<string, number> }
        >();
        for (const text of decrypted) {
          const payload = JSON.parse(text) as Payload;
          const id = (JSON.parse(payload.d) as { id: string }).id;
          let group = byType.get(payload.t);
          if (!group) {
            group = { items: [], ids: [], versions: new Map() };
            byType.set(payload.t, group);
          }
          group.items.push(payload.d);
          group.ids.push(id);
          group.versions.set(id, payload.v);
        }
        // Merge in a fixed order (settings and attachments before notes).
        for (const type of SYNC_ITEM_TYPES) {
          const group = byType.get(type);
          if (!group) continue;
          const merged = await mergeRemoteItems(
            this.db,
            this.merger,
            type,
            group.items,
            group.versions,
            group.ids
          );
          if (!merged) continue;
          if (type === "note" || type === "content") {
            for (const item of merged) {
              this.db.eventManager.publish(EVENTS.syncItemMerged, item);
              if (!item?.deleted && item?.type === "tiptap" && item.conflicted)
                conflicted.push(item.noteId);
            }
          }
        }
        received += ciphers.length;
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
  }

  private async push(force?: boolean) {
    const state = await this.requireState();
    const storage = this.db.storage();
    const key = dataKeyToSerialized(state.dataKey);
    const hashId = await createItemIdHasher(state.dataKey, state.space);
    let sent = 0;

    for await (const batch of this.db.syncer.sync.collector.collectPlain(
      PUSH_BATCH,
      force || state.pushAll
    )) {
      const payloads = batch.items.map((d) =>
        JSON.stringify({ t: batch.type, v: CURRENT_DATABASE_VERSION, d })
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

export function normalizeUsername(value: string) {
  const username = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(username))
    throw new AppoSyncError(
      "Usernames are 3 to 32 characters: letters, numbers, dot, dash or underscore.",
      "invalid_username",
      400
    );
  return username;
}
