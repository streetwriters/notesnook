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

import Merger from "../sync/merger.js";
import { Item, MaybeDeletedItem, isDeleted } from "../../types.js";
import { mergeHtml3, textHash } from "../../utils/html-merge.js";

/**
 * What each note's text was on this device right before a synced version
 * was merged into it, by content id. An open editor uses it to merge its
 * newest keystrokes (not yet saved) with the incoming text.
 */
export const textBeforeMerge = new Map<string, string>();

/**
 * Sync merger for Appojournal. When the same note was changed on this device
 * and on another one, the two texts are merged block by block (see
 * `mergeHtml3`) instead of keeping only the newest one or asking the user
 * to pick, so nothing written on either device is lost.
 */
export class AppoMerger extends Merger {
  /** Recent versions of each note's text that the server had, by content id. */
  history = new Map<string, { h: string; t: string }[]>();
  /** For each incoming note text: hashes of the versions it was written on. */
  parents = new Map<string, string[]>();

  mergeContent(
    remoteItem: MaybeDeletedItem<Item>,
    localItem: MaybeDeletedItem<Item> | undefined
  ) {
    if (
      !localItem ||
      isDeleted(localItem) ||
      isDeleted(remoteItem) ||
      localItem.type !== "tiptap" ||
      remoteItem.type !== "tiptap" ||
      localItem.locked ||
      remoteItem.locked ||
      localItem.localOnly ||
      localItem.conflicted ||
      typeof localItem.data !== "string" ||
      typeof remoteItem.data !== "string"
    )
      return super.mergeContent(remoteItem, localItem);

    textBeforeMerge.set(localItem.id, localItem.data);
    if (localItem.data === remoteItem.data) return remoteItem;

    const ancestors = this.parents.get(localItem.id);
    // Written on top of exactly what we have: nothing to merge.
    if (ancestors?.includes(textHash(localItem.data))) return remoteItem;
    // From an older app that sends no ancestors: keep the old behaviour for
    // notes not changed here.
    if (!ancestors && localItem.synced) return remoteItem;

    // The newest version both devices had.
    const known = new Map(
      (this.history.get(localItem.id) || []).map((e) => [e.h, e.t])
    );
    const common = ancestors?.find((h) => known.has(h));
    const base = common ? known.get(common) : undefined;
    const merged = mergeHtml3(base, localItem.data, remoteItem.data);
    if (merged === remoteItem.data) return remoteItem;
    return {
      ...remoteItem,
      data: merged,
      // Not synced yet: the merged text goes back to the server.
      synced: false,
      remote: false,
      dateEdited: Math.max(localItem.dateEdited, remoteItem.dateEdited),
      dateModified: Math.max(
        Date.now(),
        localItem.dateModified + 1,
        remoteItem.dateModified + 1
      )
    };
  }
}
