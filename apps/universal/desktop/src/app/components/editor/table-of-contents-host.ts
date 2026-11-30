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

import type { RefObject } from "react";
import type { EditorHeading } from "@notesnook/ui-kit";
import type { VirtualizedTreeHandle } from "../virtualized-tree";

export function tocItemProps(_id: string) {
  return {};
}

export function tocItemSx(depth: number) {
  return {
    flexDirection: "row",
    alignItems: "center",
    gap: "spacing3",
    width: "100%",
    borderRadius: "radius1",
    mb: "spacing1",
    pl: depth === 0 ? 4 : 5 + 10 * depth,
    pr: "spacing2",
    py: "spacing2"
  } as const;
}

/** The native editor doesn't report its scroll position, so no row is
 * highlighted as active. */
export function useActiveHeading(
  _sessionId: string,
  _headings: EditorHeading[],
  _treeRef: RefObject<VirtualizedTreeHandle<EditorHeading> | null>
) {}
