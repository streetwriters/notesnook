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

import { describe, expect, test } from "vitest";
import { enterDigits, eraseDigit, pasteDigits } from "./model";

describe("enterDigits", () => {
  test("a digit fills its box and moves on", () => {
    expect(enterDigits("", 6, 0, "4")).toEqual({ value: "4", focus: 1 });
    expect(enterDigits("12", 6, 2, "9")).toEqual({ value: "129", focus: 3 });
  });
  test("the last box stays focused", () => {
    expect(enterDigits("12345", 6, 5, "6")).toEqual({
      value: "123456",
      focus: 5
    });
  });
  test("letters are ignored", () => {
    expect(enterDigits("", 6, 0, "a")).toBeUndefined();
  });
  test("a digit typed into a filled box replaces it", () => {
    expect(enterDigits("5", 6, 0, "53")).toEqual({ value: "3", focus: 1 });
    expect(enterDigits("5", 6, 0, "35")).toEqual({ value: "3", focus: 1 });
    expect(enterDigits("5", 6, 0, "55")).toEqual({ value: "5", focus: 1 });
  });
  test("several digits fill the boxes from the one they were entered in", () => {
    expect(enterDigits("", 6, 0, "123456")).toEqual({
      value: "123456",
      focus: 5
    });
    expect(enterDigits("12", 6, 2, "3456")).toEqual({
      value: "123456",
      focus: 5
    });
    // The code is one string, so boxes cannot be left empty between digits.
    expect(enterDigits("12", 6, 4, "3456")).toEqual({
      value: "1234",
      focus: 5
    });
  });
});

describe("pasteDigits", () => {
  test("a pasted code fills the boxes from the first and keeps the rest", () => {
    expect(pasteDigits("", 6, "12 34-56")).toBe("123456");
    expect(pasteDigits("123456", 6, "98")).toBe("983456");
    expect(pasteDigits("", 6, "12345678")).toBe("123456");
  });
});

describe("eraseDigit", () => {
  test("erases the box's digit, or the one before an empty box", () => {
    expect(eraseDigit("123", 6, 2)).toEqual({ value: "12", focus: 2 });
    expect(eraseDigit("12", 6, 2)).toEqual({ value: "1", focus: 1 });
    expect(eraseDigit("", 6, 0)).toEqual({ value: "", focus: 0 });
  });
});
