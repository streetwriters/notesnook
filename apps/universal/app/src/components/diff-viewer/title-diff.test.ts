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

import { describe, expect, it } from "vitest";
import { diffTitle } from "./title-diff";

const join = (s: { text: string }[]) => s.map((x) => x.text).join("");

describe("diffTitle", () => {
  it("marks an appended word as inserted", () => {
    const segments = diffTitle("Shopping list", "Shopping list v2");
    expect(segments).toEqual([
      { text: "Shopping list" },
      { text: " v2", change: "inserted" }
    ]);
  });

  it("marks a replaced word as deleted then inserted", () => {
    const segments = diffTitle("Weekly plan", "Daily plan");
    expect(
      segments.filter((s) => s.change === "deleted").map((s) => s.text)
    ).toEqual(["Weekly"]);
    expect(
      segments.filter((s) => s.change === "inserted").map((s) => s.text)
    ).toEqual(["Daily"]);
  });

  it("keeps markup-like and non-ASCII titles as plain text", () => {
    const segments = diffTitle("<b>Tom & Jerry</b>", "<b>Tom & Jerry</b> café");
    expect(join(segments.filter((s) => s.change !== "deleted"))).toBe(
      "<b>Tom & Jerry</b> café"
    );
  });

  it("returns the title unchanged when nothing changed", () => {
    expect(diffTitle("Same", "Same")).toEqual([{ text: "Same" }]);
  });
});
