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

import type { EditorHeading } from "@notesnook/ui-kit";

export type EditorScroll = { top: number; height: number };

/** The ids of the headings in view or being read, as `a,b` (a stable key). */
export function getActiveHeadingIds(
  headings: EditorHeading[],
  { top: scrollTop, height }: EditorScroll
) {
  const ids: string[] = [];
  for (let i = 0; i < headings.length; i++) {
    const heading = headings[i];
    // an engine that doesn't report where headings are (the native editor)
    // has nothing to highlight; without this every heading sits at 0
    if (heading.top === undefined) continue;
    const next = headings.at(i + 1);
    const viewport = scrollTop + height - 160;
    const lessThanNext =
      next?.top !== undefined ? scrollTop <= next.top : true;
    const top = heading.top;
    const isInViewport = top <= viewport && top >= scrollTop;
    const isActive = scrollTop >= top && lessThanNext;
    if (isActive || isInViewport) ids.push(heading.id);
  }
  return ids;
}
