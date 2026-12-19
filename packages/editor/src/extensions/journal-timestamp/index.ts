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
  /** Insert a timestamp at the start of each new line made with Enter. */
  enabled: boolean;
  /** Locale for the timestamp, e.g. "it-IT". Defaults to the browser's. */
  locale?: string;
};

/**
 * "[19 dic 2026, 08:46] " in the user's language. Uses the month name so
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
  return `[${formatted}] `;
}

/** A line that holds only a timestamp (what an "empty" journal line is). */
const LONE_TIMESTAMP = /^\[[^\]\n]{1,40}\] ?$/;
/** A line that already starts with a timestamp. */
const LEADING_TIMESTAMP = /^\[[^\]\n]{1,40}\] /;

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
          const { before, after, afterStart } = split;

          // Enter at the start of a stamped line: the stamp moved down with
          // the text, nothing to add.
          if (LEADING_TIMESTAMP.test(after.textContent)) return null;

          const stamp = formatJournalTimestamp(new Date(), options.locale);
          const tr = newState.tr;
          tr.insertText(stamp, afterStart);

          // Enter on a line holding only a stamp: clear that line, so a
          // blank line between entries stays blank instead of stacking
          // empty stamps.
          if (
            after.content.size === 0 &&
            LONE_TIMESTAMP.test(before.textContent)
          ) {
            const beforeStart = afterStart - 2 - before.content.size;
            tr.delete(beforeStart, beforeStart + before.content.size);
          }

          const cursor = tr.mapping.map(afterStart, -1) + stamp.length;
          tr.setSelection(TextSelection.create(tr.doc, cursor));
          tr.setMeta(journalTimestampKey, true);
          return tr;
        }
      })
    ];
  }
});
