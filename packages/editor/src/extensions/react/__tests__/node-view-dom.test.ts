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
import { patchDOMSpec, renderDOMSpec } from "../node-view-dom.js";

test("render a spec with a content hole", () => {
  const rendered = renderDOMSpec([
    "li",
    { "data-checked": "false" },
    ["div", { class: "content" }, 0]
  ]);

  expect(rendered.dom.outerHTML).toBe(
    `<li data-checked="false"><div class="content"></div></li>`
  );
  expect(rendered.contentDOM).toBe(rendered.dom.firstChild);
});

test("patching updates attributes on the same elements", () => {
  const rendered = renderDOMSpec([
    "ul",
    { dir: "rtl", contenteditable: "false" },
    0
  ]);
  const { dom } = rendered;

  expect(
    patchDOMSpec(rendered, ["ul", { dir: null, contenteditable: null }, 0])
  ).toBe(true);

  expect(rendered.dom).toBe(dom);
  expect(dom.hasAttribute("dir")).toBe(false);
  expect(dom.hasAttribute("contenteditable")).toBe(false);
});

test("patching classes keeps classes added outside the spec", () => {
  const rendered = renderDOMSpec(["pre", { class: "code language-js" }, 0]);
  rendered.dom.classList.add("ProseMirror-selectednode");

  patchDOMSpec(rendered, ["pre", { class: "code language-ts" }, 0]);

  expect([...rendered.dom.classList].sort()).toEqual([
    "ProseMirror-selectednode",
    "code",
    "language-ts"
  ]);
});

test("patching fails if the structure changes", () => {
  const rendered = renderDOMSpec(["div", ["table", ["tbody", 0]]]);

  expect(patchDOMSpec(rendered, ["div", ["table", ["thead", 0]]])).toBe(false);
  expect(
    patchDOMSpec(rendered, ["div", ["table", ["colgroup"], ["tbody", 0]]])
  ).toBe(false);
  expect(patchDOMSpec(rendered, ["div", ["table", ["tbody", ["tr", 0]]]])).toBe(
    false
  );
});
