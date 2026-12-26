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
import { Plugin, PluginKey } from "@tiptap/pm/state";

const noteLinkTriggerKey = new PluginKey("noteLinkTrigger");

/**
 * Typing "[[" opens the "link to a note" picker, as in Appotree. The two
 * brackets are removed and the chosen note's title is inserted as a link.
 *
 * It watches the document after each change instead of key presses, so it
 * also works with phone keyboards, which often send no key events.
 */
export const NoteLinkTrigger = Extension.create({
  name: "noteLinkTrigger",

  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        key: noteLinkTriggerKey,
        view: () => ({
          update: (view, prevState) => {
            const { state } = view;
            if (state.doc.eq(prevState.doc)) return;
            const { selection } = state;
            if (!selection.empty || !editor.isEditable) return;
            const $from = selection.$from;
            if (!$from.parent.isTextblock || $from.parentOffset < 2) return;
            if ($from.parent.type.spec.code) return;
            const before = $from.parent.textBetween(
              $from.parentOffset - 2,
              $from.parentOffset
            );
            if (before !== "[[") return;
            // Only when "[[" was just typed, not when the cursor lands on it.
            if (state.doc.content.size <= prevState.doc.content.size) return;

            const create = editor.storage.createInternalLink;
            if (!create) return;
            const pos = selection.from;
            // Not inside this update: dispatching here would nest updates.
            setTimeout(() => {
              const current = view.state;
              if (current.doc.textBetween(Math.max(0, pos - 2), pos) !== "[[")
                return;
              view.dispatch(current.tr.delete(pos - 2, pos));
              create().then((link) => {
                if (!link) return;
                editor.chain().focus().setLink(link).run();
              });
            });
          }
        })
      })
    ];
  }
});
