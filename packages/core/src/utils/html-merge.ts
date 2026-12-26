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
 * Three-way merge of two versions of a note written from the same starting
 * point, so that two devices can edit one note at the same time without
 * losing text.
 *
 * The note is split into its top-level blocks (paragraphs, headings, list,
 * ...). Blocks changed on only one side take that side's change. Where both
 * sides changed the same place differently, both versions are kept, one
 * after the other. Nothing typed on either device is
 * dropped.
 */

import { parseDocument } from "htmlparser2";

/** Splits HTML into its top-level blocks, keeping each block's exact text. */
export function splitHtmlBlocks(html: string): string[] {
  if (!html) return [];
  const doc = parseDocument(html, {
    withStartIndices: true,
    withEndIndices: true,
    decodeEntities: false
  });
  const blocks: string[] = [];
  for (const node of doc.children) {
    const start = node.startIndex;
    const end = node.endIndex;
    if (start == null || end == null) continue;
    const text = html.slice(start, end + 1);
    if (!text.trim()) continue;
    blocks.push(text);
  }
  return blocks;
}

const MAX_LCS_CELLS = 4_000_000;

/**
 * Longest common subsequence of two lists, as pairs of matching indices.
 * Common starts and ends are matched first, so typical edits (adding lines,
 * changing one paragraph) stay cheap even in long notes.
 */
function lcsPairs(a: string[], b: string[]): [number, number][] {
  const pairs: [number, number][] = [];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    pairs.push([start, start]);
    start++;
  }
  let endA = a.length;
  let endB = b.length;
  const tail: [number, number][] = [];
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
    tail.push([endA, endB]);
  }

  const n = endA - start;
  const m = endB - start;
  if (n > 0 && m > 0 && n * m <= MAX_LCS_CELLS) {
    const width = m + 1;
    const table = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        table[i * width + j] =
          a[start + i] === b[start + j]
            ? table[(i + 1) * width + j + 1] + 1
            : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (a[start + i] === b[start + j]) {
        pairs.push([start + i, start + j]);
        i++;
        j++;
      } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++;
      else j++;
    }
  }
  return pairs.concat(tail.reverse());
}

function sameList(a: string[], b: string[]) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

type Hunk = { s: number; e: number; rep: string[]; side: 0 | 1 };

/** The changes that turn `base` into `side`: base range [s, e) -> rep. */
function hunks(base: string[], side: string[], id: 0 | 1): Hunk[] {
  const out: Hunk[] = [];
  let bi = 0;
  let si = 0;
  const pairs = lcsPairs(base, side);
  pairs.push([base.length, side.length]);
  for (const [x, y] of pairs) {
    if (x > bi || y > si)
      out.push({ s: bi, e: x, rep: side.slice(si, y), side: id });
    bi = x + 1;
    si = y + 1;
  }
  return out;
}

/** Applies one side's changes to base[from, to). */
function applySide(
  base: string[],
  group: Hunk[],
  side: 0 | 1,
  from: number,
  to: number
) {
  const out: string[] = [];
  let pos = from;
  for (const h of group) {
    if (h.side !== side) continue;
    out.push(...base.slice(pos, h.s), ...h.rep);
    pos = h.e;
  }
  out.push(...base.slice(pos, to));
  return out;
}

/**
 * Merges lists `local` and `remote` that both started from `base`. Changes
 * to different blocks are all applied, even next to each other. Where both
 * sides changed the same blocks differently, both versions are kept.
 */
export function mergeLists(
  base: string[],
  local: string[],
  remote: string[]
): { result: string[]; conflicts: number } {
  const all = [...hunks(base, local, 0), ...hunks(base, remote, 1)].sort(
    (p, q) => p.s - q.s || p.e - p.s - (q.e - q.s) || p.side - q.side
  );
  const result: string[] = [];
  let conflicts = 0;
  let pos = 0;

  const flush = (group: Hunk[], from: number, to: number) => {
    result.push(...base.slice(pos, from));
    pos = to;
    const sides = new Set(group.map((h) => h.side));
    if (sides.size === 1) {
      result.push(...applySide(base, group, group[0].side, from, to));
      return;
    }
    const o = base.slice(from, to);
    const a = applySide(base, group, 0, from, to);
    const b = applySide(base, group, 1, from, to);
    if (sameList(a, o)) result.push(...b);
    else if (sameList(b, o) || sameList(a, b)) result.push(...a);
    else {
      conflicts++;
      // Both versions, in an order that does not depend on which side is
      // local, so two devices merging the same edits get the same text.
      const [first, second] = a.join("") <= b.join("") ? [a, b] : [b, a];
      const seen = new Set(first);
      result.push(...first, ...second.filter((block) => !seen.has(block)));
    }
  };

  let group: Hunk[] = [];
  let gs = 0;
  let ge = 0;
  for (const h of all) {
    const insertsAtEnd =
      h.s === h.e && h.s === ge && group.some((g) => g.s === g.e && g.s === ge);
    if (group.length && (h.s < ge || insertsAtEnd)) {
      group.push(h);
      ge = Math.max(ge, h.e);
      continue;
    }
    if (group.length) flush(group, gs, ge);
    group = [h];
    gs = h.s;
    ge = h.e;
  }
  if (group.length) flush(group, gs, ge);
  result.push(...base.slice(pos));
  return { result, conflicts };
}

/**
 * Merges two versions of a note's HTML. `base` is the last version both
 * sides had; when it is unknown, the blocks the two versions share are used
 * as the starting point, so differing blocks are kept from both.
 */
export function mergeHtml3(
  base: string | undefined,
  local: string,
  remote: string
): string {
  if (local === remote) return local;
  if (base !== undefined && local === base) return remote;
  if (base !== undefined && remote === base) return local;

  const localBlocks = splitHtmlBlocks(local);
  const remoteBlocks = splitHtmlBlocks(remote);
  const baseBlocks =
    base !== undefined
      ? splitHtmlBlocks(base)
      : lcsPairs(localBlocks, remoteBlocks).map(([i]) => localBlocks[i]);
  return mergeLists(baseBlocks, localBlocks, remoteBlocks).result.join("");
}

/** Short, fast fingerprint of a text (64-bit FNV-1a, as hex). */
export function textHash(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) ^ (h1 >>> 15);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, "0") +
    (h2 >>> 0).toString(16).padStart(8, "0") +
    text.length.toString(16)
  );
}
