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

import { useLayoutEffect, type RefObject } from "react";
import type { EditorHeading } from "@notesnook/ui-kit";
import type { Theme } from "@notesnook/theme";
import type { VirtualizedTreeHandle } from "../virtualized-tree";

/** The id the active-heading highlight finds a TOC row by. */
export function tocItemProps(id: string) {
  return { id: `toc-${id}` };
}

export function tocItemSx(depth: number) {
  return {
    display: "flex",
    alignItems: "center",
    gap: "spacing3",
    width: "100%",
    textAlign: "left",
    borderRadius: "radius1",
    mb: "spacing1",
    pl: (t: unknown) =>
      `${
        depth === 0 ? (t as Theme).space?.["spacing2"] : 5 + 10 * depth
      }px`,
    pr: "spacing2",
    py: "spacing2",
    "&.active": {
      color: "accent-selected",
      bg: "background-selected"
    },
    "&.active path": {
      fill: "var(--accent-selected) !important"
    },
    "&.active p": {
      color: "paragraph-selected"
    }
  } as const;
}

/**
 * Highlights the headings in view, following the editor's scroll. The rows are
 * found by id and given a class, so it only works on the DOM.
 */
export function useActiveHeading(
  sessionId: string,
  headings: EditorHeading[],
  treeRef: RefObject<VirtualizedTreeHandle<EditorHeading> | null>
) {
  useLayoutEffect(() => {
    treeRef.current?.refresh();
    const editorScroll = document.getElementById(`editorScroll_${sessionId}`);
    function onScroll() {
      const scrollTop = editorScroll?.scrollTop || 0;
      const height = editorScroll?.clientHeight || 0;
      for (let i = 0; i < headings.length; i++) {
        const toc = headings[i];
        const element = document.getElementById(`toc-${toc.id}`);
        if (!element) continue;

        const next = headings.at(i + 1);
        const viewport = scrollTop + height - 160;
        const lessThanNext = next ? scrollTop <= (next.top ?? 0) : true;
        const top = toc.top ?? 0;
        const isInViewport = top <= viewport && top >= scrollTop;
        const isActive = scrollTop >= top && lessThanNext;

        element.classList.toggle("active", isActive || isInViewport);
      }
    }
    editorScroll?.addEventListener("scroll", onScroll);
    onScroll();
    return () => {
      editorScroll?.removeEventListener("scroll", onScroll);
    };
  }, [sessionId, headings, treeRef]);
}
