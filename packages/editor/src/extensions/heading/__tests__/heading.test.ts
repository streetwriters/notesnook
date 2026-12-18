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

import { test, expect, describe } from "vitest";
import { createEditor, h } from "../../../../test-utils/index.js";
import { Heading } from "../heading.js";
import { Editor } from "@tiptap/core";

test("collapse heading", () => {
  const { editor } = createEditor({
    extensions: {
      heading: Heading.configure({ levels: [1, 2, 3, 4, 5, 6] })
    },
    initialContent: `
      <h1>Main Heading</h1>
      <p>paragraph.</p>
      <h2>Subheading</h2>
      <p>subheading paragraph</p>
      <h1>Main heading 2</h1>
      <p>paragraph another</p>
    `
  });

  const headingPos = 0;

  editor.commands.command(({ tr }) => {
    tr.setNodeAttribute(headingPos, "collapsed", true);
    return true;
  });

  expect(editor.getHTML()).toMatchSnapshot("heading collapsed");

  editor.commands.command(({ tr }) => {
    tr.setNodeAttribute(headingPos, "collapsed", false);
    return true;
  });

  expect(editor.getHTML()).toMatchSnapshot("heading uncollapsed");
});

function pressEnter(editor: Editor) {
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
  );
}

test("pressing Enter at the end of a collapsed heading should expand it and add a paragraph at the end of its section", () => {
  const el = h("div", [
    h("h3", ["Heading"], { "data-collapsed": "true" }),
    h("p", ["Text 1"], { "data-hidden": "true" }),
    h("p", ["Text 2"], { "data-hidden": "true" }),
    h("p", ["Text 3"], { "data-hidden": "true" })
  ]);
  const { editor } = createEditor({
    extensions: {
      heading: Heading.configure({ levels: [1, 2, 3, 4, 5, 6] })
    },
    initialContent: el.outerHTML
  });

  editor.commands.setTextSelection("Heading".length + 1);
  pressEnter(editor);

  const content = editor.getJSON().content ?? [];
  expect(content).toHaveLength(5);
  expect(content[0].attrs?.collapsed).toBe(false);
  expect(content.slice(1, 4).map((node) => node.attrs?.hidden)).toStrictEqual([
    false,
    false,
    false
  ]);
  expect(content[4].type).toBe("paragraph");
  expect(content[4].content).toBeUndefined();
  expect(editor.state.selection.$from.parent).toBe(editor.state.doc.child(4));
});

test("pressing Enter at the end of a collapsed heading should expand a nested collapsed heading that ends its section", () => {
  const el = h("div", [
    h("h3", ["Heading 3"], { "data-collapsed": "true" }),
    h("p", ["Text 3"], { "data-hidden": "true" }),
    h("h4", ["Heading 4"], { "data-hidden": "true", "data-collapsed": "true" }),
    h("p", ["Text 4"], { "data-hidden": "true" })
  ]);
  const { editor } = createEditor({
    extensions: {
      heading: Heading.configure({ levels: [1, 2, 3, 4, 5, 6] })
    },
    initialContent: el.outerHTML
  });

  editor.commands.setTextSelection("Heading 3".length + 1);
  pressEnter(editor);

  const content = editor.getJSON().content ?? [];
  expect(content).toHaveLength(5);
  expect(content[0].attrs?.collapsed).toBe(false);
  expect(content[1].attrs?.hidden).toBe(false);
  expect(content[2].attrs?.hidden).toBe(false);
  expect(content[2].attrs?.collapsed).toBe(false);
  expect(content[3].attrs?.hidden).toBe(false);
  expect(content[4].type).toBe("paragraph");
  expect(content[4].attrs?.hidden).toBe(false);
});

test("pressing Enter at the end of a collapsed heading should keep collapsed nested headings collapsed if they do not end its section", () => {
  const el = h("div", [
    h("h3", ["Heading 3"], { "data-collapsed": "true" }),
    h("h4", ["Heading 4 A"], {
      "data-hidden": "true",
      "data-collapsed": "true"
    }),
    h("p", ["Text A"], { "data-hidden": "true" }),
    h("h4", ["Heading 4 B"], { "data-hidden": "true" }),
    h("p", ["Text B"], { "data-hidden": "true" })
  ]);
  const { editor } = createEditor({
    extensions: {
      heading: Heading.configure({ levels: [1, 2, 3, 4, 5, 6] })
    },
    initialContent: el.outerHTML
  });

  editor.commands.setTextSelection("Heading 3".length + 1);
  pressEnter(editor);

  const content = editor.getJSON().content ?? [];
  expect(content).toHaveLength(6);
  expect(content[0].attrs?.collapsed).toBe(false);
  expect(content[1].attrs?.hidden).toBe(false);
  expect(content[1].attrs?.collapsed).toBe(true);
  expect(content[2].attrs?.hidden).toBe(true);
  expect(content[3].attrs?.hidden).toBe(false);
  expect(content[4].attrs?.hidden).toBe(false);
  expect(content[5].type).toBe("paragraph");
  expect(content[5].attrs?.hidden).toBe(false);
});

test("replacing collapsed heading with another heading level should not unhide content", () => {
  const el = h("div", [
    h("h1", ["A collapsed heading"], { "data-collapsed": "true" }),
    h("p", ["Hidden paragraph"], { "data-hidden": "true" })
  ]);
  const { editor } = createEditor({
    extensions: {
      heading: Heading.configure({ levels: [1, 2, 3, 4, 5, 6] })
    },
    initialContent: el.outerHTML
  });

  editor.commands.setTextSelection(0);
  editor.commands.setHeading({ level: 2 });

  expect(editor.getHTML()).toMatchSnapshot();
});

const nodes: { name: string; setNode: (editor: Editor) => void }[] = [
  {
    name: "paragraph",
    setNode: (editor) => editor.commands.setParagraph()
  },
  {
    name: "codeBlock",
    setNode: (editor) => editor.commands.setCodeBlock()
  },
  {
    name: "bulletList",
    setNode: (editor) => editor.commands.toggleList("bulletList", "listItem")
  },
  {
    name: "blockquote",
    setNode: (editor) => editor.commands.toggleBlockquote()
  }
];
for (const { name, setNode } of nodes) {
  test(`replacing collapsed heading with another node (${name}) should unhide content`, () => {
    const el = h("div", [
      h("h1", ["A collpased heading"], { "data-collapsed": "true" }),
      h("p", ["Hidden paragraph"], { "data-hidden": "true" })
    ]);
    const { editor } = createEditor({
      extensions: {
        heading: Heading.configure({ levels: [1, 2, 3, 4, 5, 6] })
      },
      initialContent: el.outerHTML
    });

    editor.commands.setTextSelection(0);
    setNode(editor);

    expect(editor.getHTML()).toMatchSnapshot();
  });
}

test("empty heading should have empty class", () => {
  const { editor } = createEditor({
    extensions: {
      heading: Heading.configure({ levels: [1, 2, 3, 4, 5, 6] })
    },
    initialContent: "<h1></h1>"
  });

  const headingElement = editor.view.dom.querySelector("h1");
  expect(headingElement?.classList.contains("empty")).toBe(true);

  editor.commands.setTextSelection(0);
  editor.commands.insertContent("Some content");
  expect(headingElement?.classList.contains("empty")).toBe(false);
});

test("converting collapsed heading to lower level should unhide higher level headings", () => {
  const el = h("div", [
    h("h1", ["Level 1 (to be changed)"], { "data-collapsed": "true" }),
    h("h2", ["Level 2"], { "data-hidden": "true", "data-collapsed": "true" }),
    h("p", ["Paragraph under level 2"], { "data-hidden": "true" })
  ]);
  const { editor } = createEditor({
    extensions: {
      heading: Heading.configure({ levels: [1, 2, 3, 4, 5, 6] })
    },
    initialContent: el.outerHTML
  });

  editor.commands.setTextSelection(0);
  editor.commands.setHeading({ level: 3 });

  expect(editor.getHTML()).toMatchSnapshot();
});
