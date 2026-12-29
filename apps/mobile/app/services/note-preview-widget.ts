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
import { Note, getContentFromData } from "@notesnook/core";
import { db } from "../common/database";
import { NotesnookModule } from "../utils/notesnook-module";
import { Platform } from "react-native";

// The widget only ever shows a few hundred characters, and every update goes through a Binder
// transaction, so there is no point carrying the whole note around.
const MAX_WIDGET_BODY_LENGTH = 4000;

/**
 * The widget renders the note's text, not just the one-line headline. The full content lives in a
 * separate table, so fetch it here and attach the plain text to the serialized note.
 */
async function toWidgetNote(note: Note) {
  let body = note.headline ?? "";
  if (note.contentId) {
    try {
      const content = await db.content.get(note.contentId);
      if (content && typeof content.data === "string" && content.type) {
        const parsed = await getContentFromData(content.type, content.data);
        // Links must stay readable text, not the stored [[target|label]] markup.
        const text = parsed.toPlainText().trim();
        if (text) body = text;
      }
    } catch {
      // Locked or malformed content: fall back to the headline.
    }
  }
  return { ...note, body: body.slice(0, MAX_WIDGET_BODY_LENGTH) };
}

let timer: NodeJS.Timeout;
export const NotePreviewWidget = {
  updateNotes: () => {
    if (Platform.OS !== "android") return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const noteIds = await NotesnookModule.getWidgetNotes();
      for (const id of noteIds) {
        const newNote = await db.notes.note(id);
        if (!newNote) continue;

        const widgetNote = await toWidgetNote(newNote);
        NotesnookModule.updateWidgetNote(id, JSON.stringify(widgetNote));
      }
      // Redraw from the widgets that actually exist rather than only the ones we
      // have notes for. After app data is cleared there are none, and the widgets
      // would otherwise keep showing content that no longer exists.
      NotesnookModule.refreshWidgets();
    }, 500);
  },
  updateNote: async (id: string, note: Note) => {
    if (Platform.OS !== "android") return;
    if (id && (await NotesnookModule.hasWidgetNote(id))) {
      const widgetNote = await toWidgetNote(note);
      NotesnookModule.updateWidgetNote(id, JSON.stringify(widgetNote));
    }
  },
  /**
   * Stores the note selected in the widget's configure screen. That screen used to write the raw
   * note JSON (title + headline only), so the widget showed just the preview until the app was
   * restarted and updateNotes() rebuilt the body.
   */
  setNote: async (widgetId: string, note: Note) => {
    if (Platform.OS !== "android") return;
    const fullNote = (await db.notes.note(note.id)) ?? note;
    const widgetNote = await toWidgetNote(fullNote);
    NotesnookModule.setString(
      "appPreview",
      widgetId,
      JSON.stringify(widgetNote)
    );
  }
};
