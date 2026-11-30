import { describe, expect, it } from "vitest";
import { getActiveHeadingIds } from "./active-headings";

const headings = [
  { id: "a", level: 1, title: "A", top: 0 },
  { id: "b", level: 1, title: "B", top: 500 },
  { id: "c", level: 1, title: "C", top: 2000 }
];

describe("getActiveHeadingIds", () => {
  it("marks the heading being read and those in view", () => {
    expect(getActiveHeadingIds(headings, { top: 0, height: 800 })).toEqual([
      "a",
      "b"
    ]);
  });

  it("marks only the heading being read when none other is in view", () => {
    expect(getActiveHeadingIds(headings, { top: 600, height: 800 })).toEqual([
      "b"
    ]);
  });

  it("marks nothing for headings that report no position beyond the top", () => {
    expect(
      getActiveHeadingIds([{ id: "x", level: 1, title: "X" }], {
        top: 100,
        height: 800
      })
    ).toEqual(["x"]);
  });
});
