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
import { BlockId } from "../../block-id/block-id.js";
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

describe("pasting content above collapsed headings", () => {
  function createCollapsedDoc() {
    const el = h("div", [
      h("h1", ["A"], { "data-block-id": "ha" }),
      h("p", ["a1"], { "data-block-id": "a1" }),
      h("p", ["a2"], { "data-block-id": "a2" }),
      h("p", ["a3"], { "data-block-id": "a3" }),
      h("h1", ["B"], { "data-block-id": "hb", "data-collapsed": "true" }),
      h("p", ["b1"], { "data-block-id": "b1", "data-hidden": "true" }),
      h("p", ["b2"], { "data-block-id": "b2", "data-hidden": "true" }),
      h("h1", ["C"], { "data-block-id": "hc", "data-collapsed": "true" })
    ]);
    const { editor } = createEditor({
      extensions: {
        heading: Heading.configure({ levels: [1, 2, 3, 4, 5, 6] }),
        blockId: BlockId
      },
      initialContent: el.outerHTML
    });
    return editor;
  }

  function getVisibility(editor: Editor) {
    const result: { text: string; collapsed: boolean; hidden: boolean }[] = [];
    editor.state.doc.forEach((node) =>
      result.push({
        text: node.textContent,
        collapsed: !!node.attrs.collapsed,
        hidden: !!node.attrs.hidden
      })
    );
    return result;
  }

  for (const [name, text] of [
    ["multiple lines", "x1\nx2\nx3"],
    ["a single line", "x1"]
  ]) {
    test(`pasting ${name} should keep collapsed headings collapsed`, () => {
      const editor = createCollapsedDoc();
      const before = getVisibility(editor);

      // end of the last paragraph under A
      let pos = 0;
      editor.state.doc.forEach((node, offset, index) => {
        if (index === 3) pos = offset + node.nodeSize - 1;
      });
      editor.commands.setTextSelection(pos);
      editor.view.pasteText(text);

      const after = getVisibility(editor);
      const pasted = after.length - before.length;
      expect(pasted).toBe(text.split("\n").length - 1);
      // everything from heading B onwards must be unchanged
      expect(after.slice(after.length - 4)).toEqual(before.slice(4));
    });
  }
});

describe("removing a collapsed heading should unhide its content", () => {
  function createDoc() {
    const el = h("div", [
      h("p", ["intro"]),
      h("h1", ["B"], { "data-collapsed": "true" }),
      h("p", ["b1"], { "data-hidden": "true" }),
      h("p", ["b2"], { "data-hidden": "true" }),
      h("h1", ["C"])
    ]);
    const { editor } = createEditor({
      extensions: {
        heading: Heading.configure({ levels: [1, 2, 3, 4, 5, 6] })
      },
      initialContent: el.outerHTML
    });
    return editor;
  }

  function getHiddenNodes(editor: Editor) {
    const hidden: string[] = [];
    editor.state.doc.forEach((node) => {
      if (node.attrs.hidden) hidden.push(node.textContent);
    });
    return hidden;
  }

  test("deleting the whole heading", () => {
    const editor = createDoc();
    const from = editor.state.doc.child(0).nodeSize;
    editor.commands.deleteRange({
      from,
      to: from + editor.state.doc.child(1).nodeSize
    });

    expect(editor.state.doc.childCount).toBe(4);
    expect(getHiddenNodes(editor)).toEqual([]);
  });
});
