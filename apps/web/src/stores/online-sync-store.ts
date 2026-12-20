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
import createStore from "../common/store";
import { db } from "../common/db";
import BaseStore from "./index";
import { store as appStore } from "./app-store";
import {
  JournalEntry,
  getActiveJournalId,
  listJournals,
  takePendingSetup,
  updateJournal
} from "../common/journals";
import { logger } from "../utils/logger";

export const DEFAULT_JOURNAL_NAME = "Journal";
export const JOURNAL_EXTENSION = ".appo";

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
  /** The signed-in account is this site's admin. */
  isAdmin = false;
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
      } else if (pending.session)
        await db.appoSync.importSession(pending.session);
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
      sessionExpired: !!state && !state.token,
      journalName,
      journalId,
      journals: await listJournals(),
      loaded: true
    });
    this.set({ available: await db.appoSync.isAvailable() });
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
    if (this.get().username)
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
    const name = this.get().journalName || DEFAULT_JOURNAL_NAME;
    if (mode === "signup") {
      await db.appoSync.saveJournalName(name).catch(logger.error);
    } else {
      const { ChooseOnlineJournalDialog } = await import(
        "../dialogs/choose-online-journal-dialog"
      );
      const journals = await db.appoSync.listJournals();
      const choice = await ChooseOnlineJournalDialog.show({
        journals,
        localName: name,
        isFirstJournal: this.get().journalId === "main"
      });
      if (choice === "new") {
        const id = await db.appoSync.createJournal(name);
        await db.appoSync.useJournal(id);
      } else if (choice) {
        await db.appoSync.useJournal(choice);
        // Same journal on every device: take the online journal's name.
        const chosen = journals.find((j) => j.id === choice);
        if (chosen) await db.kv().write("journalName", chosen.name);
      } else {
        // Cancelled: stay local.
        await db.appoSync.logout();
      }
    }
    await this.get().refresh();
    if (this.get().username) await appStore.get().sync({ type: "full" });
  };

  signOut = async () => {
    await db.appoSync.logout();
    await this.get().refresh();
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
