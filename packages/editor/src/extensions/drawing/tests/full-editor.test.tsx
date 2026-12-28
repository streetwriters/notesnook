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

import { expect, test } from "vitest";
import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { useTiptap } from "../../../index";

const sceneBase64 = "eyJ2ZXJzaW9uIjoxLCJlbGVtZW50cyI6W10sImFwcFN0YXRlIjp7fX0=";

test("full editor (useTiptap, wie in der App): pasteHTML mit div[data-drawing] erzeugt drawing-Node", async () => {
  const el = document.createElement("div");
  document.body.appendChild(el);
  let editorRef: any = null;

  function Comp() {
    const editor = useTiptap({ element: el, placeholder: "test" } as any);
    editorRef = editor;
    return null;
  }

  await act(async () => {
    createRoot(el).render(React.createElement(Comp));
  });

  expect(editorRef).toBeTruthy();
  expect(editorRef.schema.nodes.drawing).toBeTruthy();

  editorRef.view.pasteHTML(`<div data-drawing="${sceneBase64}"></div>`);
  const types = editorRef.state.doc.content.content.map(
    (n: any) => n.type.name
  );
  expect(types).toContain("drawing");
});
