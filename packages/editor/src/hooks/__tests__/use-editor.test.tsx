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

import { test, expect } from "vitest";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Extension, Node } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { EditorView } from "@tiptap/pm/view";
import { useEditor } from "../use-editor.js";

const Search = Extension.create({
  name: "search",
  addCommands: () => ({ endSearch: () => () => true })
});

test("editor view is not destroyed while it is being updated", () => {
  let rerender: () => void = () => {};
  let destroyedDuringUpdate: boolean | undefined;

  const Box = Node.create({
    name: "box",
    group: "block",
    content: "block+",
    parseHTML: () => [{ tag: "div.box" }],
    renderHTML: () => ["div", { class: "box" }, 0],
    addNodeView:
      () =>
      ({ editor }) => {
        const view: EditorView = editor.view;
        const dom = document.createElement("div");
        return {
          dom,
          contentDOM: dom,
          update: () => {
            if (destroyedDuringUpdate === undefined) {
              flushSync(rerender);
              destroyedDuringUpdate = view.isDestroyed;
            }
            return true;
          }
        };
      }
  });

  let editor: ReturnType<typeof useEditor> | undefined;
  function App() {
    const [nonce, setNonce] = useState(0);
    rerender = () => setNonce((n) => n + 1);
    editor = useEditor(
      {
        element: document.createElement("div"),
        extensions: [StarterKit, Box, Search],
        content: `<div class="box"><p>one</p></div>`
      },
      [nonce]
    );
    return null;
  }

  flushSync(() => createRoot(document.createElement("div")).render(<App />));
  const { state } = editor!;
  editor!.view.dispatch(state.tr.insertText("x", 2));

  expect(destroyedDuringUpdate).toBe(false);
});
