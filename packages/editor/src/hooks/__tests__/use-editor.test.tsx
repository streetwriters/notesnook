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
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Extension, Node } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { useEditor } from "../use-editor.js";

const Search = Extension.create({
  name: "search",
  addCommands: () => ({ endSearch: () => () => true })
});

function mountEditor() {
  let createdNodeViews = 0;
  const Box = Node.create({
    name: "box",
    group: "block",
    content: "block+",
    parseHTML: () => [{ tag: "div.box" }],
    renderHTML: () => ["div", { class: "box" }, 0],
    addNodeView: () => () => {
      createdNodeViews++;
      const dom = document.createElement("div");
      return { dom, contentDOM: dom };
    }
  });

  let rerender = () => {};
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
  return {
    editor: editor!,
    rerender: () => flushSync(rerender),
    createdNodeViews: () => createdNodeViews
  };
}

test("mounting the editor builds its view only once", () => {
  const { editor, createdNodeViews } = mountEditor();

  expect(createdNodeViews()).toBe(1);
  expect(editor.view.isDestroyed).toBe(false);
  expect(editor.view.dom.parentElement).toBe(editor.options.element);
});

test("changing the editor's dependencies recreates its view", () => {
  const { editor, rerender, createdNodeViews } = mountEditor();
  const view = editor.view;

  rerender();

  expect(createdNodeViews()).toBe(2);
  expect(view.isDestroyed).toBe(true);
  expect(editor.view).not.toBe(view);
});
