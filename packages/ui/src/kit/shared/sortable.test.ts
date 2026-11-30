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
import {
  gapOf,
  shiftOf,
  slotForKey,
  startsOf,
  targetIndex
} from "./sortable";

const sizes = [100, 80, 120];

describe("sortable arithmetic", () => {
  it("finds the gap from the list's size", () => {
    expect(gapOf(sizes, 320)).toBe(10);
    expect(gapOf(sizes, 300)).toBe(0);
    expect(gapOf([100], 100)).toBe(0);
    expect(gapOf(sizes, undefined)).toBe(0);
  });

  it("starts each item after the previous one and the gap", () => {
    expect(startsOf(sizes, 10)).toEqual([0, 110, 200]);
  });

  it("targets the slot under the dragged item's centre", () => {
    expect(targetIndex(sizes, 10, 0, 0)).toBe(0);
    // centre 50 + 100 = 150: inside the second item (110..190)
    expect(targetIndex(sizes, 10, 0, 100)).toBe(1);
    expect(targetIndex(sizes, 10, 0, 400)).toBe(2);
    expect(targetIndex(sizes, 10, 2, -400)).toBe(0);
  });

  it("moves the items between the two slots out of the way", () => {
    // dragging item 0 over to slot 2: items 1 and 2 move back by 100 + gap
    expect(shiftOf(0, 0, 2, sizes, 10)).toBe(0);
    expect(shiftOf(1, 0, 2, sizes, 10)).toBe(-110);
    expect(shiftOf(2, 0, 2, sizes, 10)).toBe(-110);
    // dragging item 2 over to slot 1: item 1 moves forward by 120 + gap
    expect(shiftOf(1, 2, 1, sizes, 10)).toBe(130);
    expect(shiftOf(0, 2, 1, sizes, 10)).toBe(0);
  });

  it("maps keys to slots along the axis", () => {
    expect(slotForKey("ArrowRight", 0, 3, false)).toBe(1);
    expect(slotForKey("ArrowLeft", 0, 3, false)).toBe(0);
    expect(slotForKey("ArrowDown", 1, 3, true)).toBe(2);
    expect(slotForKey("ArrowDown", 2, 3, true)).toBe(2);
    expect(slotForKey("Home", 2, 3, true)).toBe(0);
    expect(slotForKey("End", 0, 3, true)).toBe(2);
    expect(slotForKey("ArrowDown", 1, 3, false)).toBeUndefined();
  });
});
