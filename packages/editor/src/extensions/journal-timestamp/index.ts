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

export type JournalTimestampOptions = {
  /** Insert a timestamp at the start of each new paragraph made with Enter. */
  enabled: boolean;
  /** Locale for the timestamp, e.g. "it-IT". Defaults to the browser's. */
  locale?: string;
};

/**
 * "[19 dic 2026, 08:46] " in the user's language. Uses the month name so
 * it is readable at a glance and can't be confused between day/month orders.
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

const LONE_TIMESTAMP = /^\[[^\]\n]{1,40}\] ?$/;

/**
 * Journal mode: every time Enter starts a new paragraph, the new line begins
 * with the current date and time in brackets. Lists, code blocks, tables and
 * Shift+Enter line breaks keep their normal behaviour.
 */
export const JournalTimestamp = Extension.create<JournalTimestampOptions>({
  name: "journalTimestamp",
  // Run before the default Enter handling so we can split the paragraph
  // ourselves and add the timestamp in one undo step.
  priority: 1000,

  addOptions() {
    return { enabled: false, locale: undefined };
  },

  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        if (!this.options.enabled || editor.view.composing) return false;

        const { $from, empty } = editor.state.selection;
        if (!empty) return false;
        if ($from.parent.type.name !== "paragraph") return false;
        // Only plain paragraphs: at the top level or inside a blockquote or
        // callout. Leave list items, tables, etc. alone.
        for (let depth = $from.depth - 1; depth > 0; depth--) {
          const name = $from.node(depth).type.name;
          if (name !== "blockquote" && name !== "callout") return false;
        }

        // Enter on a line that holds only a fresh timestamp leaves a blank
        // line and moves the timestamp down, instead of stacking empty
        // timestamps.
        const paragraph = $from.parent;
        const start = $from.start();
        const chain = editor.chain();
        if (LONE_TIMESTAMP.test(paragraph.textContent))
          chain.deleteRange({
            from: start,
            to: start + paragraph.content.size
          });

        return chain
          .splitBlock()
          .insertContent(
            formatJournalTimestamp(new Date(), this.options.locale)
          )
          .run();
      }
    };
  }
});
