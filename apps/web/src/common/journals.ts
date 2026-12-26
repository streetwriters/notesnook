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
The journals (.appo files) kept on this device. Each journal is its own
SQLite database, encrypted with its own random key. The list and the keys
are stored in the key store, which is encrypted with the passphrase, so
nobody can see which journals exist without unlocking.

The first journal keeps the original database ("notesnook") and key, so
existing installs keep working unchanged.
*/

import {
  authenticatedUsername,
  isLocalAccessRequested
} from "./start-sign-in-state";
import { checkImportedFolders } from "./folder-depth";
import type { ImportedNode } from "./appotree-io";
import type { AppoSyncState } from "@notesnook/core";
import { useKeyStore } from "../interfaces/key-store";

export const FIRST_JOURNAL_ID = "main";

export type JournalEntry = {
  id: string;
  name: string;
  createdAt: number;
  /** Local journals deliberately created or opened by the user. */
  localExplicit?: boolean;
  /** Set when the journal syncs with an online account. */
  online?: {
    username: string;
    space?: string;
    /** Set for a journal another account shares with you. */
    owner?: string;
    role?: "read" | "write";
  };
};

export type PendingJournalSetup = {
  journalId: string;
  name: string;
  session?: AppoSyncState;
  /** Download the online journal once, as a separate local copy. */
  copyOnly?: boolean;
  initializeNote?: boolean;
};

const keys = () => useKeyStore.getState();
const TAB_JOURNAL = "appojournal.activeJournal";

function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

function toBase64(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(value: string) {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)).buffer;
}

export async function listJournals(): Promise<JournalEntry[]> {
  const list = (await keys().getValue("journals")) || [];
  if (!list.some((j) => j.id === FIRST_JOURNAL_ID))
    list.unshift({
      id: FIRST_JOURNAL_ID,
      name: "Journal",
      createdAt: 0,
      localExplicit: false
    });
  return list;
}

async function saveJournals(list: JournalEntry[]) {
  await keys().setValue("journals", list);
}

export function isVisibleLocalJournal(j: JournalEntry) {
  return !j.online && j.localExplicit !== false;
}

export async function getActiveJournalId() {
  const list = await listJournals();
  const tabId = sessionStorage.getItem(TAB_JOURNAL);
  const active = await keys().getValue("activeJournal");
  const lastOnline = await keys().getValue("lastOnlineJournal");
  const username = authenticatedUsername();
  let chosen: JournalEntry | undefined;
  if (isLocalAccessRequested()) {
    chosen =
      list.find((j) => j.id === tabId && isVisibleLocalJournal(j)) ||
      list.find((j) => isVisibleLocalJournal(j));
    if (!chosen) {
      const base = list.find((j) => j.id === FIRST_JOURNAL_ID && !j.online);
      if (base) {
        await updateJournal(base.id, { localExplicit: true });
        chosen = base;
      } else {
        const id = await createJournal("Locale");
        sessionStorage.setItem(TAB_JOURNAL, id);
        return id;
      }
    }
  } else if (username) {
    const same = (j: JournalEntry) => j.online?.username === username;
    chosen =
      list.find((j) => j.id === tabId && same(j)) ||
      list.find((j) => j.id === lastOnline && same(j)) ||
      list.find(same) ||
      list.find((j) => j.id === tabId && !j.online) ||
      list.find((j) => !j.online);
    if (!chosen) {
      const id = await createJournal(
        "Journal",
        undefined,
        false,
        undefined,
        false,
        false
      );
      sessionStorage.setItem(TAB_JOURNAL, id);
      return id;
    }
  } else {
    chosen =
      list.find((j) => j.id === tabId) ||
      list.find((j) => j.id === lastOnline && j.online) ||
      list.find((j) => j.id === active && j.online) ||
      list.find((j) => j.online) ||
      list.find((j) => j.id === active) ||
      list[0];
  }
  sessionStorage.setItem(TAB_JOURNAL, chosen.id);
  return chosen.id;
}

export async function lastOnlineJournalId() {
  return keys().getValue("lastOnlineJournal");
}

export async function rememberOnlineJournal(id: string) {
  await keys().setValue("lastOnlineJournal", id);
}

/** SQLite database name of a journal. */
export function databaseName(id: string) {
  return id === FIRST_JOURNAL_ID ? undefined : `appo-${id}`;
}

/** Database key of a journal other than the first (made on first use). */
export async function getJournalKey(id: string): Promise<ArrayBuffer> {
  const all = (await keys().getValue("journalKeys")) || {};
  if (all[id]) return fromBase64(all[id]);
  const key = crypto.getRandomValues(new Uint8Array(64));
  await keys().setValue("journalKeys", { ...all, [id]: toBase64(key) });
  return key.buffer;
}

/** Updates what the list shows for a journal (name, online account). */
export async function updateJournal(
  id: string,
  patch: Partial<Omit<JournalEntry, "id">>
) {
  const list = await listJournals();
  const index = list.findIndex((j) => j.id === id);
  if (index < 0) return;
  list[index] = { ...list[index], ...patch };
  if ("online" in patch && !patch.online) delete list[index].online;
  if (patch.online) list[index].localExplicit = false;
  await saveJournals(list);
  if (patch.online) await rememberOnlineJournal(id);
}

/**
 * Adds a journal to this device. The name (and, for an online journal, the
 * signed-in session) are applied the first time it opens.
 */
export async function createJournal(
  name: string,
  session?: AppoSyncState,
  copyOnly = false,
  importedNodes?: ImportedNode[],
  initializeNote = false,
  localExplicit = !session || copyOnly
): Promise<string> {
  if (importedNodes) checkImportedFolders(importedNodes);
  const id = randomId();
  const list = await listJournals();
  list.push({
    id,
    name,
    createdAt: Date.now(),
    localExplicit,
    online:
      session && !copyOnly
        ? {
            username: session.username,
            space: session.space,
            owner: session.owner,
            role: session.role
          }
        : undefined
  });
  if (importedNodes) {
    const imports = (await keys().getValue("pendingJournalImports")) || {};
    await keys().setValue("pendingJournalImports", {
      ...imports,
      [id]: { name, nodes: importedNodes }
    });
  }
  await saveJournals(list);
  await keys().setValue("pendingJournalSetup", {
    journalId: id,
    name,
    session,
    copyOnly,
    initializeNote
  });
  return id;
}

export async function pendingJournalImport(id: string) {
  return (await keys().getValue("pendingJournalImports"))?.[id];
}

export async function clearJournalImport(id: string) {
  const imports = (await keys().getValue("pendingJournalImports")) || {};
  if (!imports[id]) return;
  delete imports[id];
  await keys().setValue("pendingJournalImports", imports);
}

/** Returns (and forgets) the setup waiting for this journal, if any. */
export async function takePendingSetup(journalId: string) {
  const pending = await keys().getValue("pendingJournalSetup");
  if (!pending || pending.journalId !== journalId) return;
  await keys().setValue("pendingJournalSetup", null);
  return pending;
}

export async function stageJournalSession(
  id: string,
  name: string,
  session: AppoSyncState
) {
  await keys().setValue("pendingJournalSetup", {
    journalId: id,
    name,
    session
  });
}

/**
 * Opens another journal. The app reloads and asks for the passphrase again,
 * so nothing of the current journal stays in memory.
 */
export async function switchJournal(id: string) {
  // Persist the current node before changing which database opens on reload.
  const { useEditorStore } = await import("../stores/editor-store");
  await useEditorStore.getState().rememberActiveNode();
  const target = (await listJournals()).find((j) => j.id === id);
  if (target && isVisibleLocalJournal(target))
    sessionStorage.setItem("appojournal.localSwitch", "1");
  else sessionStorage.removeItem("appojournal.localSwitch");
  sessionStorage.setItem(TAB_JOURNAL, id);
  await keys().setValue("activeJournal", id);
  if ((await listJournals()).some((j) => j.id === id && j.online))
    await rememberOnlineJournal(id);
  // Start the other journal on its home screen, not on an open dialog.
  history.replaceState(null, "", location.pathname);
  await keys().relock("switch");
}

/**
 * Removes a journal from this device. Its key is deleted first, which makes
 * the data unreadable even if the browser keeps the files; then the files
 * are deleted. The online copy, if any, is not touched.
 */
export async function removeJournal(id: string) {
  if (id === FIRST_JOURNAL_ID)
    throw new Error("The first journal can't be removed.");
  if (id === (await getActiveJournalId()))
    throw new Error("Open another journal before removing this one.");
  await clearJournalImport(id);
  const all = (await keys().getValue("journalKeys")) || {};
  delete all[id];
  await keys().setValue("journalKeys", all);
  await saveJournals((await listJournals()).filter((j) => j.id !== id));

  const name = databaseName(id)!;
  try {
    const root = await navigator.storage?.getDirectory?.();
    await root?.removeEntry(name, { recursive: true });
  } catch {
    // not stored in OPFS, or already gone
  }
  try {
    indexedDB.deleteDatabase(name);
  } catch {
    // ignore
  }
}
