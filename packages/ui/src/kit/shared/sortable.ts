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

// The arithmetic behind the kit's SortableList, kept free of components so one
// implementation serves both targets and can be tested without a window.

/** How far the pointer moves before a press becomes a drag. */
export const DRAG_DISTANCE = 10;

/** The space between items, worked out from the list's own size. */
export function gapOf(sizes: number[], total: number | undefined) {
  if (total === undefined || sizes.length < 2) return 0;
  const used = sizes.reduce((sum, size) => sum + size, 0);
  return Math.max(0, (total - used) / (sizes.length - 1));
}

/** Where each item starts along the list's axis. */
export function startsOf(sizes: number[], gap: number) {
  let position = 0;
  return sizes.map((size) => {
    const start = position;
    position += size + gap;
    return start;
  });
}

/** The slot an item dragged from `from` by `delta` is over. */
export function targetIndex(
  sizes: number[],
  gap: number,
  from: number,
  delta: number
) {
  const starts = startsOf(sizes, gap);
  const center = starts[from] + sizes[from] / 2 + delta;
  for (let i = 0; i < sizes.length; i++) {
    if (center < starts[i] + sizes[i] + gap / 2) return i;
  }
  return sizes.length - 1;
}

/** How far item `index` moves out of the way of the one dragged `from` to `to`. */
export function shiftOf(
  index: number,
  from: number,
  to: number,
  sizes: number[],
  gap: number
) {
  if (index === from) return 0;
  const distance = sizes[from] + gap;
  if (from < to && index > from && index <= to) return -distance;
  if (from > to && index < from && index >= to) return distance;
  return 0;
}

/** The slot a key moves a picked-up item to, or `undefined` for other keys. */
export function slotForKey(
  key: string,
  to: number,
  count: number,
  vertical: boolean
) {
  const back = vertical ? "ArrowUp" : "ArrowLeft";
  const forward = vertical ? "ArrowDown" : "ArrowRight";
  if (key === back) return Math.max(0, to - 1);
  if (key === forward) return Math.min(count - 1, to + 1);
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return undefined;
}
