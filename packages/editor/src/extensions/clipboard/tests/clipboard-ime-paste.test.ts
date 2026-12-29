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
import { Clipboard } from "../index.js";
import { Paragraph } from "../../paragraph/index.js";
import BulletList from "../../bullet-list/index.js";
import { ListItem } from "../../list-item/index.js";

function dispatchBeforeInput(
  editor: ReturnType<typeof createEditor>["editor"],
  inputType: string,
  data: string,
  cancelable = true
) {
  const event = new InputEvent("beforeinput", {
    inputType,
    data,
    cancelable,
    bubbles: true
  });
  editor.view.dom.dispatchEvent(event);
  return event;
}

test("multi-line keyboard insert is routed through plain-text paste", () => {
  const { editor } = createEditor({
    element: document.createElement("div"),
    initialContent: '<p data-spacing="single"></p>',
    extensions: { paragraph: Paragraph, clipboard: Clipboard }
  });

  const event = dispatchBeforeInput(editor, "insertText", "line1\n\nline2");

  expect(event.defaultPrevented).toBe(true);
  expect(
    (
      editor.state.doc.toJSON().content as {
        attrs?: { spacing?: string };
        content?: { text?: string }[];
      }[]
    ).map((node) => ({
      spacing: node.attrs?.spacing,
      text: node.content?.[0]?.text
    }))
  ).toStrictEqual([
    { spacing: "single", text: "line1" },
    { spacing: "single", text: undefined },
    { spacing: "single", text: "line2" }
  ]);
});

test("keyboard Enter sent as insertText newline is left alone", () => {
  const { editor } = createEditor({
    element: document.createElement("div"),
    initialContent: "<p>abcd</p>",
    extensions: { paragraph: Paragraph, clipboard: Clipboard }
  });

  const before = editor.getHTML();
  const event = dispatchBeforeInput(editor, "insertText", "\n");

  expect(event.defaultPrevented).toBe(false);
  expect(editor.getHTML()).toBe(before);
});

test("multi-line insertReplacementText is left alone", () => {
  const { editor } = createEditor({
    element: document.createElement("div"),
    initialContent: "<p>abcd</p>",
    extensions: { paragraph: Paragraph, clipboard: Clipboard }
  });

  const before = editor.getHTML();
  const event = dispatchBeforeInput(editor, "insertReplacementText", "a\n\nb");

  expect(event.defaultPrevented).toBe(false);
  expect(editor.getHTML()).toBe(before);
});

test("non-cancelable multi-line insertText is left alone", () => {
  const { editor } = createEditor({
    element: document.createElement("div"),
    initialContent: "<p>abcd</p>",
    extensions: { paragraph: Paragraph, clipboard: Clipboard }
  });

  const before = editor.getHTML();
  const event = dispatchBeforeInput(editor, "insertText", "a\n\nb", false);

  expect(event.defaultPrevented).toBe(false);
  expect(editor.getHTML()).toBe(before);
});

test("keyboard Enter inside a list item is left alone", () => {
  const { editor } = createEditor({
    element: document.createElement("div"),
    initialContent: h("ul", [h("li", [h("p", ["abcd"])])]).outerHTML,
    extensions: {
      paragraph: Paragraph,
      bulletList: BulletList,
      listItem: ListItem,
      clipboard: Clipboard
    }
  });
  editor.commands.setTextSelection(3);

  const before = editor.getHTML();
  const event = dispatchBeforeInput(editor, "insertText", "\n");

  expect(event.defaultPrevented).toBe(false);
  expect(editor.getHTML()).toBe(before);
});
