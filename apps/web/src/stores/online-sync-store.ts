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
import { ONLINE_JOURNALS_ENABLED } from "../common/appo-version";
import createStore from "../common/store";
import { db } from "../common/db";
import BaseStore from "./index";
import { store as appStore } from "./app-store";
import {
  JournalEntry,
  pendingJournalImport,
  clearJournalImport,
  getActiveJournalId,
  listJournals,
  takePendingSetup,
  updateJournal,
  createJournal,
  stageJournalSession,
  lastOnlineJournalId,
  switchJournal
} from "../common/journals";
import { logger } from "../utils/logger";
import { showToast } from "../utils/toast";
import { useKeyStore } from "../interfaces/key-store";

export const DEFAULT_JOURNAL_NAME = "Journal";
export const JOURNAL_EXTENSION = ".appo";

/** Un quaderno ricevuto è modificabile soltanto con un permesso esplicito. */
export const isSharedReadOnly = (s: {
  owner?: string;
  role?: "read" | "write";
}) => !!s.owner && s.role !== "write";

/** Turns what the user typed into a safe journal name (no extension). */
export function cleanJournalName(value: string) {
  return (
    value
      .replace(/\.appo$/i, "")
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "")
      .trim()
      .slice(0, 60) || DEFAULT_JOURNAL_NAME
  );
}

/**
 * Where the journal is kept, and its name. "local" = only on this device;
 * "online" = on this device and, encrypted, on the sync server.
 */
class OnlineSyncStore extends BaseStore<OnlineSyncStore> {
  /** Signed-in username, or undefined in local-only mode. */
  username: string | undefined = undefined;
  /** For a journal shared with you: the owner's email and your permission. */
  owner: string | undefined = undefined;
  role: "read" | "write" | undefined = undefined;
  accessRevoked = false;
  /** The signed-in account is this site's admin. */
  isAdmin = false;
  shared = false;
  pendingInvites = 0;
  // 1.41: only accepted invitations change the journal colour. Discard
  // responses from a previous journal or an older request after a revocation.
  private memberRequest = 0;
  refreshMembers = async () => {
    const { journalId, username, owner, sessionExpired } = this.get();
    const request = ++this.memberRequest;
    if (!journalId || !username || owner || sessionExpired) return;
    try {
      const members = await db.appoSync.listMembers();
      if (request !== this.memberRequest || this.get().journalId !== journalId ||
          this.get().username !== username || this.get().owner) return;
      this.set({
        shared: members.some(m => m.status === "accepted"),
        pendingInvites: members.filter(m => m.status === "pending").length
      });
    } catch { /* Keep the last known state during a connection interruption. */ }
  };
  /** Online mode was on, but the session ended: the user must sign in. */
  sessionExpired = false;
  /** Whether this server offers online sync at all. */
  available = false;
  /** Journal name without extension; undefined until first-run setup. */
  journalName: string | undefined = undefined;
  /** Id of the open journal and all journals on this device. */
  journalId = "";
  journals: JournalEntry[] = [];
  loaded = false;

  refreshPermission = async () => {
    const state = await db.appoSync.getState();
    this.set({
      role: state?.owner ? state.role : undefined,
      accessRevoked: !!state?.accessRevoked
    });
  };

  /** Runs once after the database opens. */
  init = async () => {
    const journalId = await getActiveJournalId();
    // A journal just created or downloaded: apply its name and session.
    const pending = await takePendingSetup(journalId);
    if (pending) {
      await db.kv().write("journalName", cleanJournalName(pending.name));
      if (pending.session && pending.copyOnly) {
        // A copy of the server's version: download it once, then keep it
        // as a local journal that is not linked to the account.
        await db.appoSync.importSession(pending.session, true);
        try {
          await db.sync({ type: "fetch" });
        } finally {
          await db.appoSync.detach();
        }
        await appStore.get().refresh();
      } else if (pending.session) {
        await db.appoSync.importSession(pending.session);
        if (pending.initializeNote) {
          const { ensureInitialJournalNote } = await import(
            "../common/journal"
          );
          await ensureInitialJournalNote(pending.name, true);
        }
      }
    }
    const imported = await pendingJournalImport(journalId);
    if (imported) {
      const { restoreJournalNodes } = await import("../common/appotree-io");
      try {
        await restoreJournalNodes(imported.name, imported.nodes);
        await clearJournalImport(journalId);
      } catch (error) {
        await this.get().refresh();
        showToast(
          "error",
          "Importazione non completata. Riapri il quaderno per riprovare."
        );
        throw error;
      }
      const [first] = await db.notes.all.limit(1).items();
      if (first) {
        const { useEditorStore } = await import("./editor-store");
        await useEditorStore.getState().openSession(first.id);
      }
    }
    // The account's name may have changed (to an email) in another journal.
    if ((await db.appoSync.getState())?.token)
      await db.appoSync.refreshAccountName().catch(() => undefined);
    await this.get().refresh();
    if (pending?.session && !pending.copyOnly)
      await appStore.get().sync({ type: "full" });
  };

  refresh = async () => {
    const state = await db.appoSync.getState();
    const journalId = await getActiveJournalId();
    const journalName = (await db.kv().read("journalName")) || undefined;
    // Keep the device's list of journals in step with the open one.
    await updateJournal(journalId, {
      ...(journalName ? { name: journalName } : {}),
      online: state
        ? {
            username: state.username,
            space: state.space,
            owner: state.owner,
            role: state.owner ? state.role : undefined
          }
        : undefined
    });
    this.set({
      username: state?.token ? state.username : undefined,
      owner: state?.owner,
      role: state?.owner ? state.role : undefined,
      accessRevoked: !!state?.accessRevoked,
      sessionExpired: !!state && !state.token,
      shared: state?.owner ? !state.accessRevoked : this.get().journalId === journalId && this.get().shared,
      pendingInvites: !state?.owner && this.get().journalId === journalId ? this.get().pendingInvites : 0,
      journalName,
      journalId,
      journals: await listJournals(),
      loaded: true
    });
    this.set({
      available: ONLINE_JOURNALS_ENABLED && (await db.appoSync.isAvailable())
    });
    if (ONLINE_JOURNALS_ENABLED) await this.refreshMembers();
    if (state?.token)
      db.appoSync
        .account()
        .then((a) => this.set({ isAdmin: !!a.isAdmin }))
        .catch(() => undefined);
    else this.set({ isAdmin: false });
  };

  setJournalName = async (name: string) => {
    const clean = cleanJournalName(name);
    await db.kv().write("journalName", clean);
    this.set({ journalName: clean });
    await this.get().refresh();
    // Online journals keep their (encrypted) name on the server too.
    if (ONLINE_JOURNALS_ENABLED && this.get().username)
      await db.appoSync
        .saveJournalName(clean)
        .catch((e) => logger.error(e, "Could not save journal name"));
  };

  /**
   * Call after creating an account or signing in. On sign-in the account
   * may already hold journals: the user picks which one this is (or a new
   * one). Then syncing starts.
   */
  onSignedIn = async (mode: "signup" | "login" | "recover") => {
    const current = this.get();
    if (mode === "login") {
      const state = await db.appoSync.getState();
      const linked = current.journals.find(
        (j) => j.id === current.journalId
      )?.online;
      if (
        state?.token &&
        linked?.username === state.username &&
        linked.owner === state.owner &&
        (linked.space || "main") === (state.space || "main")
      ) {
        await this.get().refresh();
        db.appoSync.startTimers();
        await appStore.get().sync({ type: "full" });
        return;
      }
    }
    const name = current.journalName || DEFAULT_JOURNAL_NAME;
    const session = await db.appoSync.exportSession();
    const local = await listJournals();
    const currentEntry = local.find((j) => j.id === current.journalId);
    let id = "main",
      onlineName = name;
    let initializeNote = mode === "signup";
    if (mode === "signup") {
      await db.appoSync.saveJournalName(name, "main");
    } else {
      const online = await db.appoSync.listJournals();
      const linked = local.find(
        (j) =>
          j.id === current.journalId &&
          j.online?.username === session.username &&
          !j.online.owner
      );
      const lastOnline = await lastOnlineJournalId();
      const preferred =
        linked ||
        local.find(
          (j) =>
            j.id === lastOnline &&
            j.online?.username === session.username &&
            !j.online.owner
        ) ||
        local.find(
          (j) => j.online?.username === session.username && !j.online.owner
        );
      const chosen =
        (preferred &&
          online.find((j) => j.id === (preferred.online?.space || "main"))) ||
        [...online].sort(
          (a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)
        )[0];
      if (chosen) {
        id = chosen.id;
        onlineName = chosen.name;
        if (
          chosen.id === "main" &&
          chosen.createdAt === 0 &&
          chosen.items === undefined
        ) {
          onlineName = name;
          await db.appoSync.saveJournalName(name, "main");
          initializeNote = true;
        }
      } else {
        id = await db.appoSync.createJournal(name);
        initializeNote = true;
      }
    }
    const existing = local.find(
      (j) =>
        j.online?.username === session.username &&
        !j.online.owner &&
        (j.online.space || "main") === id
    );
    const targetSession = { ...session, space: id === "main" ? undefined : id };
    const hasLocalNotes =
      (await db.notes.exportable.count()) > 0 ||
      (await db.notebooks.all.count()) > 0;
    if (existing && existing.id !== current.journalId) {
      await db.appoSync.detach();
      await stageJournalSession(existing.id, onlineName, targetSession);
      await switchJournal(existing.id);
      return;
    }
    if (!existing && (hasLocalNotes || currentEntry?.online)) {
      await db.appoSync.detach();
      const newId = await createJournal(
        onlineName,
        targetSession,
        false,
        undefined,
        initializeNote
      );
      await switchJournal(newId);
      return;
    }
    await db.appoSync.useJournal(id);
    await db.kv().write("journalName", onlineName);
    if (initializeNote) {
      const { ensureInitialJournalNote } = await import("../common/journal");
      await ensureInitialJournalNote(onlineName, true);
    }
    await this.get().refresh();
    db.appoSync.startTimers();
    await appStore.get().sync({ type: "full" });
  };

  signOut = async () => {
    await db.appoSync.endOnlineSession();
    await useKeyStore.getState().relock("switch");
  };
}

const [useStore, store] = createStore<OnlineSyncStore>(
  (set, get) => new OnlineSyncStore(set, get)
);
export { useStore, store };

/** "online" when synced (or waiting to sign in again), else "local". */
export function useJournalMode() {
  return useStore((s) => (s.username || s.sessionExpired ? "online" : "local"));
}
