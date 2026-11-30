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

import { useNoteStatistics } from "./manager";

/** Tiptap reports its counts as soon as it loads. */
export function useFooterStatistics() {
  return useNoteStatistics();
}

export const statisticsPanelSx = {
  width: ["100%", "fit-content"] as string[],
  minWidth: "120px",
  border: "1px solid",
  borderColor: "border-secondary",
  borderRadius: "radius2",
  boxShadow: "0 4px 25px 0 rgba(0, 0, 0, 0.05)",
  bg: "background",
  flexDirection: "column",
  py: "spacing2",
  justifyContent: "center"
} as const;
