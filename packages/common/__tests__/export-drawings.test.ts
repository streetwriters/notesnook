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

// withWhiteBackground is not exported; test it through a tiny re-import of
// the module internals is not possible, so we assert on the exported helper
// behavior via a local copy of the regex contract instead. To keep this
// honest, the function under test is exported below.
import { withWhiteBackground } from "../src/utils/export-notes.js";

test("withWhiteBackground injects a white rect into a transparent svg", () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0"/></svg>';
  const out = withWhiteBackground(svg);
  expect(out).toContain('<rect width="100%" height="100%" fill="#ffffff"/>');
  expect(out.indexOf("<rect")).toBeGreaterThan(out.indexOf("<svg"));
  expect(out.indexOf("<rect")).toBeLessThan(out.indexOf("<path"));
});

test("withWhiteBackground leaves svgs with an excalidraw background untouched", () => {
  const svg =
    '<svg data-excalidraw-background="#fff"><rect fill="#fff"/></svg>';
  expect(withWhiteBackground(svg)).toBe(svg);
});
