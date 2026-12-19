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
import { Node as PMNode, ResolvedPos } from "@tiptap/pm/model";
import {
  EditorState,
  Plugin,
  PluginKey,
  TextSelection,
  Transaction
} from "@tiptap/pm/state";

export type JournalTimestampOptions = {
  /** Add a timestamp at the end of each line when Enter starts a new one. */
  enabled: boolean;
  /** Locale for the timestamp, e.g. "it-IT". Defaults to the browser's. */
  locale?: string;
};

/**
 * "[19 dic 2026, 08:46]" in the user's language. Uses the month name so
 * the date can't be misread (19/12 vs 12/19).
 */
export function formatJournalTimestamp(date: Date, locale?: string) {
  const formatted = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
  return `[${formatted}]`;
}

/** A line that already ends with a timestamp. */
const TRAILING_TIMESTAMP = /\[[^\]\n]{1,40}\]\s*$/;

const journalTimestampKey = new PluginKey("journalTimestamp");

/** Paragraphs at the top level, or inside quotes and callouts only. */
function isJournalParagraph($pos: ResolvedPos) {
  if ($pos.parent.type.name !== "paragraph") return false;
  for (let depth = $pos.depth - 1; depth > 0; depth--) {
    const name = $pos.node(depth).type.name;
    if (name !== "blockquote" && name !== "callout") return false;
  }
  return true;
}

function isUserEdit(tr: Transaction) {
  if (tr.getMeta(journalTimestampKey)) return false;
  // Undo/redo, paste, drop and programmatic content loads must not stamp.
  if (tr.getMeta("history$")) return false;
  if (tr.getMeta("paste") || tr.getMeta("uiEvent")) return false;
  if (tr.getMeta("preventSave") || tr.getMeta("ignoreEdit")) return false;
  if (tr.getMeta("isUpdatingContent")) return false;
  return true;
}

/**
 * Was this change "the user split one line into two, cursor at the start of
 * the second line"? This is checked on the result instead of on the key
 * press, so it works however the line break arrived: a physical Enter, an
 * Android/iOS on-screen keyboard (which doesn't send a normal key event),
 * or the editor's own Enter handling. No text may be added or removed by
 * the split itself.
 */
function findSplit(oldState: EditorState, newState: EditorState) {
  const oldSel = oldState.selection;
  const newSel = newState.selection;
  if (!oldSel.empty || !newSel.empty) return;

  const $old = oldSel.$from;
  const $new = newSel.$from;
  if ($new.parentOffset !== 0) return;
  if ($old.depth !== $new.depth || $new.depth < 1) return;
  if (!isJournalParagraph($old) || !isJournalParagraph($new)) return;

  const containerDepth = $new.depth - 1;
  if ($old.start(containerDepth) !== $new.start(containerDepth)) return;

  const oldContainer = $old.node(containerDepth);
  const newContainer = $new.node(containerDepth);
  if (newContainer.childCount !== oldContainer.childCount + 1) return;

  const index = $old.index(containerDepth);
  if ($new.index(containerDepth) !== index + 1) return;

  const before: PMNode = newContainer.child(index);
  const after: PMNode = $new.parent;
  if (before.type.name !== "paragraph") return;
  if (before.textContent + after.textContent !== $old.parent.textContent)
    return;

  return { before, after, afterStart: $new.start() };
}

export const JournalTimestamp = Extension.create<JournalTimestampOptions>({
  name: "journalTimestamp",

  // Runs before the paragraph extension's own Shift-Enter handler.
  priority: 1000,

  addOptions() {
    return { enabled: false, locale: undefined };
  },

  addStorage() {
    return { skipNext: false };
  },

  addKeyboardShortcuts() {
    // Shift+Enter (and Mod+Enter) make a "soft" line in the same entry:
    // no timestamp. Let the paragraph extension do the actual work.
    const skip = () => {
      this.storage.skipNext = true;
      setTimeout(() => (this.storage.skipNext = false));
      return false;
    };
    return { "Shift-Enter": skip, "Mod-Enter": skip };
  },

  addProseMirrorPlugins() {
    const options = this.options;
    const storage = this.storage;
    return [
      new Plugin({
        key: journalTimestampKey,
        appendTransaction(transactions, oldState, newState) {
          if (!options.enabled || storage.skipNext) return null;
          if (!transactions.some((tr) => tr.docChanged)) return null;
          if (!transactions.every(isUserEdit)) return null;
          // A split is 1-2 steps (sometimes 3 with marks). Anything bigger
          // is a paste, a format change or a content load.
          const steps = transactions.reduce((n, tr) => n + tr.steps.length, 0);
          if (steps > 3) return null;

          const split = findSplit(oldState, newState);
          if (!split) return null;
          const { before, afterStart } = split;

          // Only a line with text gets a timestamp: a blank line stays
          // blank, and a line that already ends with one (Enter pressed
          // again at the end of an old entry) isn't stamped twice.
          const text = before.textContent;
          if (text.trim().length === 0) return null;
          if (TRAILING_TIMESTAMP.test(text)) return null;

          // The line just written ends 2 positions before the new line
          // starts (closing + opening paragraph tokens).
          const beforeEnd = afterStart - 2;
          const stamp =
            (/\s$/.test(text) ? "" : " ") +
            formatJournalTimestamp(new Date(), options.locale);
          const tr = newState.tr;
          // Plain text, without the marks (bold, links...) of the line.
          tr.insert(beforeEnd, newState.schema.text(stamp));
          tr.setSelection(
            TextSelection.create(tr.doc, tr.mapping.map(afterStart))
          );
          tr.setMeta(journalTimestampKey, true);
          return tr;
        }
      })
    ];
  }
});
