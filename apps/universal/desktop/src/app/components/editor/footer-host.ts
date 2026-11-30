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

import { useMemo } from "react";
import { useEditorStore } from "../../stores/editor-store";
import { getNoteStatistics } from "../../utils/note-statistics";
import { useEditorManager, useNoteStatistics } from "./manager";

/**
 * The note's counts. Until the native editor reports (it queries on load),
 * count the stored note, so a reopened long note shows its words and the
 * auto-save notice at once.
 */
export function useFooterStatistics() {
  const reported = useNoteStatistics();
  const stored = useEditorStore((store) => {
    const session = store.getActiveSession();
    const data =
      session && "content" in session ? session.content?.data : undefined;
    return typeof data === "string" ? data : undefined;
  });
  const hasReported = useEditorManager((store) =>
    store.activeEditorId
      ? !!store.editors[store.activeEditorId]?.statistics
      : false
  );
  return useMemo(
    () => (hasReported ? reported : getNoteStatistics(stored)),
    [hasReported, reported, stored]
  );
}

export const statisticsPanelSx = {
  minWidth: "120px",
  border: "1px solid",
  borderColor: "border-secondary",
  borderRadius: "radius2",
  boxShadow: "menu",
  bg: "background",
  flexDirection: "column",
  py: "spacing2",
  justifyContent: "center"
} as const;
