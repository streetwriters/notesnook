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
import { DOM, jsxToDOMSpec, NodeViewContent } from "../node-view-jsx.js";
import { renderDOMSpec } from "../node-view-dom.js";

test("convert jsx to a dom spec", () => {
  const rendered = renderDOMSpec(
    jsxToDOMSpec(
      <DOM.li data-drag-image="true" contentEditable={false}>
        <DOM.div className="content">
          <NodeViewContent />
        </DOM.div>
      </DOM.li>
    )
  );

  expect(rendered.dom.outerHTML).toBe(
    `<li data-drag-image="true" contenteditable="false"><div class="content"></div></li>`
  );
  expect(rendered.contentDOM).toBe(rendered.dom.firstChild);
});

test("sx is compiled into a class synchronously", () => {
  const rendered = renderDOMSpec(
    jsxToDOMSpec(
      <DOM.div sx={{ display: "flex", mt: 2 }}>
        <NodeViewContent />
      </DOM.div>
    )
  );
  const className = rendered.dom.className;

  expect(className).toMatch(/^nn-node-view-sx-/);
  const css = Array.from(document.querySelectorAll("style"))
    .map((style) => style.textContent)
    .join("");
  expect(css).toContain(`.${className}.${className}{`);
  expect(css).toContain("display:flex;margin-top:10px;}");
});

test("event handlers, components and text are rejected", () => {
  expect(() => jsxToDOMSpec(<DOM.div onClick={() => {}} />)).toThrow(/onClick/);
  const props = { style: { color: "red" } } as object;
  expect(() => jsxToDOMSpec(<DOM.div {...props} />)).toThrow(/sx/);
  expect(() => jsxToDOMSpec(<NodeViewContent />)).toThrow();
  const Component = () => null;
  expect(() => jsxToDOMSpec(<Component />)).toThrow();
  expect(() => jsxToDOMSpec(<DOM.div>text</DOM.div>)).toThrow(/Text/);
});
