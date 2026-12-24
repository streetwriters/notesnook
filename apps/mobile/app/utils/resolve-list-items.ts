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

import { resolveItems } from "@notesnook/common";
import { Item, TrashItem } from "@notesnook/core";
import { db } from "../common/database";

/**
 * `resolveItems` from @notesnook/common returns nothing for trash items. A
 * trashed note keeps its colour relation, so resolve just that (tags,
 * reminders etc. stay undefined). Everything else
 * delegates to `resolveItems`.
 */
export async function resolveListItems(ids: string[], items: Item[]) {
  if (items[0]?.type !== "trash") return resolveItems(ids, items);

  const noteIds = items
    .filter((item) => (item as TrashItem).itemType === "note")
    .map((item) => item.id);
  if (!noteIds.length) return [];

  const relations = await db.relations
    .to({ type: "note", ids: noteIds }, "color")
    .get();
  const colors = relations.length
    ? await db.colors.all.records(
        Array.from(new Set(relations.map((r) => r.fromId)))
      )
    : {};

  return items.map((item) => {
    const relation = relations.find((r) => r.toId === item.id);
    const color = relation ? colors[relation.fromId] : undefined;
    return color ? { color } : undefined;
  });
}
