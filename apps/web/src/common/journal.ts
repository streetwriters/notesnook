/*
This file is part of the Notesnook project (https://notesnook.com/)

Copyright (C) 2023 Streetwriters (Private) Limited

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

import { db } from "./db";
import { navigate } from "../navigation";
import { useEditorStore } from "../stores/editor-store";
import { useStore as useNoteStore } from "../stores/note-store";
import { useStore as useNotebookStore } from "../stores/notebook-store";

export const JOURNAL_NOTEBOOK_TITLE = "Journal";

/** "2026-12-18", in the user's local time zone. */
export function isoDate(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`;
}

/**
 * Entry titles start with the ISO date so they sort by day and can be found
 * again whatever the language, e.g. "2026-12-18 · Friday".
 */
export function journalEntryTitle(date = new Date()) {
  const weekday = date.toLocaleDateString(undefined, { weekday: "long" });
  return `${isoDate(date)} · ${weekday}`;
}

async function getJournalNotebookId() {
  const existing = await db.notebooks.all.find((eb) =>
    eb("title", "==", JOURNAL_NOTEBOOK_TITLE)
  );
  if (existing) return existing.id;
  const id = await db.notebooks.add({ title: JOURNAL_NOTEBOOK_TITLE });
  if (!id) throw new Error("Could not create the Journal notebook.");
  await useNotebookStore.getState().refresh();
  return id;
}

/**
 * Opens today's journal entry, creating it (and the Journal notebook) the
 * first time it's needed each day, and shows the Journal notebook's list.
 */
export async function openTodayEntry(
  date = new Date(),
  options: { showList?: boolean } = {}
) {
  const notebookId = await getJournalNotebookId();
  const prefix = isoDate(date);

  let note = await db.notes.all.find((eb) => eb("title", "like", `${prefix}%`));
  if (!note) {
    const noteId = await db.notes.add({
      title: journalEntryTitle(date),
      content: { type: "tiptap", data: "<p></p>" }
    });
    if (!noteId) throw new Error("Could not create today's entry.");
    await db.notes.addToNotebook(notebookId, noteId);
    await useNoteStore.getState().refresh();
    note = await db.notes.note(noteId);
  }

  if (options.showList !== false) navigate(`/notebooks/${notebookId}`);
  if (note) await useEditorStore.getState().openSession(note.id);
  return { notebookId };
}

/** Give an empty local journal a named first note, once per journal. */
export async function ensureInitialJournalNote(
  name: string,
  allowOnline = false
) {
  const editor = useEditorStore.getState();
  const navigation = editor.getNavigationRevision();
  if ((await db.kv().read("journalInitialNoteId")) !== undefined) return;
  if (
    (!allowOnline && (await db.appoSync.getState())) ||
    (await db.notes.exportable.count()) > 0
  ) {
    await db.kv().write("journalInitialNoteId", null);
    return;
  }
  const id = await db.notes.add({
    title: name,
    content: { type: "tiptap", data: "<p></p>" }
  });
  await db.kv().write("journalInitialNoteId", id);
  await useNoteStore.getState().refresh();
  const current = useEditorStore.getState();
  if (current.getNavigationRevision() === navigation &&
      (!current.getActiveSession() || current.getActiveSession()?.type === "new"))
    await current.openSession(id);
}
