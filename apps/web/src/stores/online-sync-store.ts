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
  /** Online mode was on, but the session ended: the user must sign in. */
  sessionExpired = false;
  /** Whether this server offers online sync at all. */
  available = false;
  /** Journal name without extension; undefined until first-run setup. */
  journalName: string | undefined = undefined;
  loaded = false;

  refresh = async () => {
    const state = await db.appoSync.getState();
    this.set({
      username: state?.token ? state.username : undefined,
      sessionExpired: !!state && !state.token,
      journalName: (await db.kv().read("journalName")) || undefined,
      loaded: true
    });
    this.set({ available: await db.appoSync.isAvailable() });
  };

  setJournalName = async (name: string) => {
    const clean = cleanJournalName(name);
    await db.kv().write("journalName", clean);
    this.set({ journalName: clean });
  };

  /** Call after signing in: starts syncing right away. */
  onSignedIn = async () => {
    await this.get().refresh();
    await appStore.get().sync({ type: "full" });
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
