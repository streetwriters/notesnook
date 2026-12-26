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
import { mergeHtml3, splitHtmlBlocks } from "../html-merge.js";

const p = (...lines: string[]) => lines.map((l) => `<p>${l}</p>`).join("");

test("split keeps each block exactly", () => {
  expect(
    splitHtmlBlocks('<p>a &amp; b</p>\n<h1 id="x">T</h1><ul><li>1</li></ul>')
  ).toEqual(["<p>a &amp; b</p>", '<h1 id="x">T</h1>', "<ul><li>1</li></ul>"]);
});

test("only one side changed: take that change", () => {
  const base = p("a", "b");
  expect(mergeHtml3(base, p("a", "b", "c"), base)).toBe(p("a", "b", "c"));
  expect(mergeHtml3(base, base, p("x", "b"))).toBe(p("x", "b"));
});

test("both added lines at the end: keep both, same order on both devices", () => {
  const base = p("a");
  expect(mergeHtml3(base, p("a", "local"), p("a", "remote"))).toBe(
    p("a", "local", "remote")
  );
  expect(mergeHtml3(base, p("a", "remote"), p("a", "local"))).toBe(
    p("a", "local", "remote")
  );
});

test("edits in different paragraphs are combined", () => {
  const base = p("a", "b", "c");
  expect(mergeHtml3(base, p("A", "b", "c"), p("a", "b", "C", "d"))).toBe(
    p("A", "b", "C", "d")
  );
});

test("same paragraph edited on both sides: both versions kept", () => {
  const base = p("a", "b");
  expect(mergeHtml3(base, p("a", "b remote"), p("a", "b local"))).toBe(
    p("a", "b local", "b remote")
  );
});

test("delete on one side, untouched on the other: deleted", () => {
  const base = p("a", "b", "c");
  expect(mergeHtml3(base, p("a", "c"), p("a", "b", "c", "d"))).toBe(
    p("a", "c", "d")
  );
});

test("unknown base: shared blocks once, the rest from both", () => {
  expect(mergeHtml3(undefined, p("a", "x", "c"), p("a", "y", "c"))).toBe(
    p("a", "x", "y", "c")
  );
});

test("long notes stay fast", () => {
  const lines = Array.from({ length: 5000 }, (_, i) => `line ${i}`);
  const base = p(...lines);
  const start = Date.now();
  const merged = mergeHtml3(base, p(...lines, "L"), p("R", ...lines));
  expect(merged).toBe(p("R", ...lines, "L"));
  expect(Date.now() - start).toBeLessThan(2000);
});

test("changes to neighbouring paragraphs are both kept, once", () => {
  const base = p("a", "b");
  expect(mergeHtml3(base, p("a", "b [time]", "new"), p("a edited", "b"))).toBe(
    p("a edited", "b [time]", "new")
  );
});

test("merging the same edits on both devices gives the same text", () => {
  const base = p("a", "b", "c");
  const x = p("a", "x", "b", "c", "end x");
  const y = p("a", "b", "y", "c", "end y");
  expect(mergeHtml3(base, x, y)).toBe(mergeHtml3(base, y, x));
});
