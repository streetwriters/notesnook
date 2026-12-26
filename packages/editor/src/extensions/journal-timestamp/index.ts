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

import { Extension } from "@tiptap/core";
import {
  EditorState,
  Plugin,
  PluginKey,
  TextSelection,
  Transaction
} from "@tiptap/pm/state";

export type JournalTimestampOptions = {
  enabled: boolean;
  locale?: string;
};

export function formatJournalTimestamp(date: Date, locale?: string) {
  const formatted = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(date);
  return "[" + formatted + "]";
}

const TRAILING_TIMESTAMP = /\[[^\]\n]{1,40}\][ \t]*$/;
const journalTimestampKey = new PluginKey("journalTimestamp");

function isUserEdit(tr: Transaction) {
  if (tr.getMeta(journalTimestampKey)) return false;
  if (tr.getMeta("history$")) return false;
  if (tr.getMeta("paste") || tr.getMeta("uiEvent")) return false;
  if (tr.getMeta("preventSave") || tr.getMeta("ignoreEdit")) return false;
  if (tr.getMeta("isUpdatingContent")) return false;
  return true;
}

/** Recognize paragraph splits from desktop and mobile keyboards. */
function findSplit(oldState: EditorState, newState: EditorState) {
  const oldSel = oldState.selection;
  const newSel = newState.selection;
  if (!oldSel.empty || !newSel.empty) return;
  const $new = newSel.$from;
  if ($new.parentOffset !== 0 || $new.parent.type.name !== "paragraph") return;
  if (!oldSel.$from.parent.isTextblock) return;
  // Splitting a paragraph adds two positions, and a list item adds four.
  const sizeChange = newState.doc.content.size - oldState.doc.content.size;
  if (sizeChange !== 2 && sizeChange !== 4) return;
  if (oldState.doc.textContent !== newState.doc.textContent) return;
  // Find the text block immediately before the new paragraph, including
  // when Enter splits a list item.
  for (let depth = $new.depth; depth > 0; depth--) {
    const index = $new.index(depth - 1);
    if (!index) continue;
    let previous = $new.node(depth - 1).child(index - 1);
    let end = $new.before(depth) - 1;
    while (!previous.isTextblock) {
      if (!previous.lastChild) return;
      previous = previous.lastChild;
      end--;
    }
    return { text: previous.textContent, end };
  }
}

export const JournalTimestamp = Extension.create<JournalTimestampOptions>({
  name: "journalTimestamp",

  addOptions() {
    return { enabled: false, locale: undefined };
  },

  addStorage() {
    return { enabled: this.options.enabled };
  },

  addProseMirrorPlugins() {
    const options = this.options;
    const storage = this.storage;
    return [
      new Plugin({
        key: journalTimestampKey,
        appendTransaction(transactions, oldState, newState) {
          if (!storage.enabled) return null;
          if (!transactions.some((tr) => tr.docChanged)) return null;
          if (!transactions.every(isUserEdit)) return null;
          const steps = transactions.reduce((n, tr) => n + tr.steps.length, 0);
          if (steps > 3) return null;

          const split = findSplit(oldState, newState);
          if (!split || !split.text.trim() || TRAILING_TIMESTAMP.test(split.text))
            return null;
          const separator = /\s$/.test(split.text) ? "" : " ";
          const stamp = separator + formatJournalTimestamp(new Date(), options.locale ?? "it-IT");
          const tr = newState.tr;
          tr.insert(split.end, newState.schema.text(stamp));
          tr.setSelection(
            TextSelection.create(tr.doc, tr.mapping.map(newState.selection.from))
          );
          tr.setMeta(journalTimestampKey, true);
          return tr;
        }
      })
    ];
  }
});
