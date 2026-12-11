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
import { createEditor, h } from "../../../../test-utils/index.js";
import { Paragraph } from "../../paragraph/paragraph.js";
import { Blockquote } from "../blockquote.js";

test("hitting backspace at the start of a paragraph after a blockquote and before a horizontal rule", () => {
  const el = h("div", [
    h("blockquote", [h("p", ["foo"])]),
    h("p", ["bar"]),
    h("hr"),
    h("p", ["qux1"])
  ]);
  const { editor } = createEditor({
    initialContent: el.innerHTML,
    extensions: {
      paragraph: Paragraph,
      blockquote: Blockquote
    }
  });
  // start of "bar"
  editor.commands.setTextSelection(8);

  editor.view.someProp("handleKeyDown", (f) =>
    f(editor.view, new KeyboardEvent("keydown", { key: "Backspace" }))
  );

  expect(editor.state.doc.toString()).toBe(
    'doc(blockquote(paragraph("foo"), paragraph("bar")), horizontalRule, paragraph("qux1"))'
  );
});
