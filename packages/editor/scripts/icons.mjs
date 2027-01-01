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

/**
 * Generates src/toolbar/icons.ts from the shared SVGs in packages/icons.
 *
 * The editor is compiled by tsc & can't import SVG files, so their paths are
 * copied over as strings.
 */

import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(path.join(__dirname, ".."));
const SVGS_DIR = path.resolve(ROOT_DIR, "..", "icons", "svgs");
const OUTPUT_PATH = path.join(ROOT_DIR, "src", "toolbar", "icons.ts");

const ICONS = {
  bold: "format-text-b",
  italic: "format-text-italic",
  underline: "format-text-underline",
  strikethrough: "format-text-strikethrough",
  code: "format-code-simple",
  codeRemove: "code-remove",
  alignCenter: "text-align-center",
  alignLeft: "text-align-left",
  alignRight: "text-align-right",
  alignJustify: "text-align-justify",
  subscript: "format-text-subscript",
  superscript: "format-text-superscript",
  horizontalRule: "horizontal-rule",
  codeblock: "code",
  blockquote: "quotes",
  formatClear: "format-text-t-slash",
  ltr: "paragraph-right",
  rtl: "paragraph-left",
  numberedList: "format-list-numbers",
  bulletList: "format-list-dashes",
  highlight: "format-highlighter",
  textColor: "text-color",
  noteLink: "file-link",
  link: "format-link-simple-horizontal",
  linkRemove: "link-break",
  openLink: "arrow-square-out",
  copyLink: "copy-simple",
  openSource: "globe-simple",
  webClip: "article-ny-times",
  simplifyWebClip: "article",
  linkEdit: "link-pencil",
  linkSettings: "link-gear",
  webclipSettings: "article-gear",
  fullscreen: "corners-out",
  url: "format-link-simple-horizontal",
  image: "image",
  previewAttachment: "eye-open",
  imageDownload: "image-download",
  imageFailed: "image-broken",
  imageSettings: "image-gear",
  colorClear: "prohibit",
  save: "floppy-disk",
  copy: "copy-simple",
  check: "check",
  checkbox: "check-square",
  clear: "broom",
  loading: "circle-notch",
  more: "dots-three-vertical",
  upload: "upload",
  camera: "camera",
  attachment: "paperclip",
  table: "table",
  rowProperties: "rows",
  insertRowBelow: "rows-plus-bottom",
  insertRowAbove: "rows-plus-top",
  moveRowDown: "arrow-down",
  moveRowUp: "arrow-up",
  deleteRow: "row-remove",
  toggleHeaderRow: "table-header-row",
  columnProperties: "columns",
  insertColumnRight: "columns-plus-right",
  insertColumnLeft: "columns-plus-left",
  moveColumnRight: "arrow-right",
  moveColumnLeft: "arrow-left",
  deleteColumn: "column-remove",
  cellProperties: "cell-gear",
  cellBorderColor: "pencil-simple-line",
  backgroundColor: "paint-bucket",
  borderColor: "pencil-simple-line",
  sortDesc: "sort-descending",
  sortTaskList: "sort-ascending",
  deleteTable: "table-remove",
  mergeCells: "arrows-in-line-horizontal",
  splitCells: "arrows-out-line-horizontal",
  checklist: "list-checks",
  dragHandle: "dots-six-vertical",
  previousMatch: "arrow-up",
  nextMatch: "arrow-down",
  replaceOne: "replace",
  replaceAll: "replace-all",
  replace: "replace",
  attachmentSettings: "paperclip-gear",
  caseSensitive: "text-aa",
  wholeWord: "whole-word",
  regex: "regex",
  embed: "embed",
  embedSettings: "embed-gear",
  palette: "palette",
  tableSettings: "table-gear",
  math: "format-math-operations",
  mathBlock: "function",
  callout: "chat",
  outlineList: "tree-structure",
  fontFamily: "text-aa",
  fontSize: "text-t",
  heading: "format-text-h-one",
  indent: "text-indent",
  outdent: "text-outdent",
  csv: "file-csv",
  plus: "plus",
  minus: "minus",
  close: "close",
  delete: "trash-simple",
  download: "download-simple",
  chevronDown: "caret-down",
  chevronUp: "caret-up",
  chevronRight: "caret-right",
  chevronLeft: "caret-left",
  circle: "ellipse",
  arrowLeft: "arrow-left",
  resize: "notches",
  readonlyOn: "pencil-simple-slash",
  readonlyOff: "pencil-simple",
  selectAllUnchecked: "select-all",
  selectAllChecked: "check-square-offset",
  checkList: "check-square",
  pin: "pin",
  note: "file-text",
  notebook: "book",
  tag: "hash"
};

function toPath(name) {
  const svg = fs.readFileSync(path.join(SVGS_DIR, `${name}.svg`), "utf-8");
  if (
    !svg.includes('viewBox="0 0 256 256"') ||
    /<(?!\/?(svg|path)\b)|stroke=|transform=/.test(svg)
  )
    throw new Error(
      `${name}.svg must only contain filled paths in a 256x256 box.`
    );
  return [...svg.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]).join("");
}

export function generateIcons() {
  const license = fs
    .readFileSync(__filename, "utf-8")
    .match(/^\/\*[\s\S]+?\*\//)[0];
  const icons = Object.entries(ICONS).map(([id, name]) => {
    // matches how prettier formats long strings
    const separator = id.length > 4 ? "\n    " : " ";
    return `  ${id}:${separator}"${toPath(name)}",\n`;
  });
  const output = `${license}

// Generated by scripts/icons.mjs from packages/icons. Do not edit by hand.

export const Icons = {
${icons.join("")}  none: ""
};

export type IconNames = keyof typeof Icons;
`;
  // only write on change, otherwise `npm run watch` would rebuild forever
  if (
    !fs.existsSync(OUTPUT_PATH) ||
    fs.readFileSync(OUTPUT_PATH, "utf-8") !== output
  )
    fs.writeFileSync(OUTPUT_PATH, output);
}

if (process.argv[1] === __filename) generateIcons();
