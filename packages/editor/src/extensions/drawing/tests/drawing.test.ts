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
import { createEditor, h } from "../../../../test-utils";
import { DrawingNode } from "../drawing";
import { ClipboardDOMParser } from "../../clipboard/clipboard-dom-parser";
import {
  base64ToScene,
  emptyScene,
  sceneToBase64,
  svgToBase64,
  previewToSrc,
  sceneToInitialData,
  requestAutoOpen,
  consumeAutoOpenRequest,
  editingAppState,
  exportAppState,
  previewToSvgMarkup,
  fitPreview,
  estimateSceneSize,
  MAX_DRAWING_PREVIEW_BYTES,
  MAX_DRAWING_SCENE_BYTES,
  EXPORT_BACKGROUND_COLOR
} from "../utils";

const sceneBase64 = sceneToBase64({
  version: 1,
  elements: [{ id: "a", type: "rectangle" }],
  appState: {}
});
const previewBase64 = svgToBase64("<svg></svg>");

test("insertDrawing inserts a drawing node with attributes", () => {
  const { editor } = createEditor({
    element: h("div"),
    extensions: { drawing: DrawingNode }
  });

  editor.commands.insertDrawing({
    drawing: sceneBase64,
    preview: previewBase64
  });

  expect(editor.isActive("drawing")).toBe(true);
  const html = editor.getHTML();
  expect(html).toContain("data-drawing");
  expect(html).toContain(sceneBase64);
  expect(html).toContain(`data-preview="${previewBase64}"`);
});

test("drawing node survives HTML round-trip with attributes intact", () => {
  const { editor } = createEditor({
    element: h("div"),
    initialContent: `<div data-drawing="${sceneBase64}" data-preview="${previewBase64}"></div>`,
    extensions: { drawing: DrawingNode }
  });

  const node = editor.state.doc.firstChild;
  expect(node?.type.name).toBe("drawing");
  expect(node?.attrs.drawing).toBe(sceneBase64);
  expect(node?.attrs.preview).toBe(previewBase64);

  const html = editor.getHTML();
  expect(html).toContain(`data-drawing="${sceneBase64}"`);
  expect(html).toContain(`data-preview="${previewBase64}"`);
});

test("updateDrawing updates attributes of matching drawing nodes", () => {
  const { editor } = createEditor({
    element: h("div"),
    initialContent: `<div data-drawing="${sceneBase64}"></div>`,
    extensions: { drawing: DrawingNode }
  });

  const newPreview = svgToBase64("<svg><rect /></svg>");
  const result = editor.commands.updateDrawing({ preview: newPreview });

  expect(result).toBe(true);
  expect(editor.state.doc.firstChild?.attrs.preview).toBe(newPreview);
  expect(editor.state.doc.firstChild?.attrs.drawing).toBe(sceneBase64);
});

test("pasting HTML (insertContent with HTML string, like text/html clipboard) creates a drawing node", () => {
  const { editor } = createEditor({
    element: h("div"),
    extensions: { drawing: DrawingNode }
  });

  editor.commands.insertContent(
    `<div data-drawing="${sceneBase64}" data-preview="${previewBase64}"></div>`
  );

  const node = editor.state.doc.firstChild;
  expect(node?.type.name).toBe("drawing");
  expect(node?.attrs.drawing).toBe(sceneBase64);
  expect(editor.getHTML()).toContain(`data-drawing="${sceneBase64}"`);
});

test("clipboard paste simulation: text/html with div[data-drawing] parses to a drawing slice", () => {
  const { editor } = createEditor({
    element: h("div"),
    extensions: { drawing: DrawingNode }
  });

  const html = `<div data-drawing="${sceneBase64}" data-preview="${previewBase64}">some label text</div>`;
  const dom = new DOMParser().parseFromString(html, "text/html");
  const slice = ClipboardDOMParser.fromSchema(editor.schema).parseSlice(
    dom.body
  );

  const first = slice.content.firstChild;
  expect(first?.type.name).toBe("drawing");
  expect(first?.attrs.drawing).toBe(sceneBase64);
  expect(first?.attrs.preview).toBe(previewBase64);
});

test("sceneToInitialData keeps files so embedded images survive re-open", () => {
  const scene = {
    version: 2,
    elements: [{ id: "img1", type: "image" }],
    appState: {},
    files: { img1: { id: "img1", dataURL: "data:image/png;base64,AAAA" } }
  };
  const initialData = sceneToInitialData(scene);
  expect(initialData.files).toEqual(scene.files);
  expect(initialData.elements).toEqual(scene.elements);
  expect(initialData.scrollToContent).toBe(true);

  // and through the base64 round-trip used by the node attribute
  const restored = base64ToScene(sceneToBase64(scene as never));
  expect(sceneToInitialData(restored!).files).toEqual(scene.files);
});

test("auto-open flag is requested once and consumed once", () => {
  expect(consumeAutoOpenRequest()).toBe(false);
  requestAutoOpen();
  expect(consumeAutoOpenRequest()).toBe(true);
  expect(consumeAutoOpenRequest()).toBe(false);
});

test("editing appState is transparent, export appState uses white", () => {
  const editing = editingAppState({ viewBackgroundColor: "#ff0000" });
  expect(editing.viewBackgroundColor).toBe("transparent");
  const exported = exportAppState({ viewBackgroundColor: "#123456", zoom: 2 });
  expect(exported.viewBackgroundColor).toBe(EXPORT_BACKGROUND_COLOR);
  expect(exported.zoom).toBe(2);
});

test("previewToSvgMarkup decodes base64 svg and rejects non-svg", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
  expect(previewToSvgMarkup(svgToBase64(svg))).toBe(svg);
  expect(previewToSvgMarkup(svgToBase64("not an svg"))).toBeNull();
  expect(previewToSvgMarkup(null)).toBeNull();
});

test("fitPreview drops oversized previews, keeps normal ones", () => {
  const small = "abc";
  expect(fitPreview(small)).toBe(small);
  const huge = "x".repeat(MAX_DRAWING_PREVIEW_BYTES + 1);
  expect(fitPreview(huge)).toBeNull();
});

test("estimateSceneSize counts elements, appState and embedded file payloads", () => {
  const elements = [{ id: "a", type: "rectangle" }];
  const appState = { viewBackgroundColor: "transparent" };
  const files = { img1: { dataURL: "data:image/png;base64,AAAA" } };
  const size = estimateSceneSize(elements, appState, files);
  expect(size).toBeGreaterThan(JSON.stringify(elements).length);
  expect(size).toBeGreaterThan(files.img1.dataURL.length);
  expect(size).toBeLessThan(MAX_DRAWING_SCENE_BYTES);
  // empty scene is tiny
  expect(estimateSceneSize([], {}, {})).toBeLessThan(100);
});

test("scene base64 helpers round-trip and tolerate invalid input", () => {
  const scene = emptyScene();
  expect(base64ToScene(sceneToBase64(scene))).toEqual(scene);
  expect(base64ToScene("!!!not-base64!!!")).toBeNull();
  expect(base64ToScene(null)).toBeNull();
  expect(previewToSrc(previewBase64)).toBe(
    `data:image/svg+xml;base64,${previewBase64}`
  );
  expect(previewToSrc(null)).toBeNull();
});
