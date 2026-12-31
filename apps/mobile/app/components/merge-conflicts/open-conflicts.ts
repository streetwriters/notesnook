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

import { db } from "../../common/database";
import { eSendEvent } from "../../services/event-manager";
import Navigation from "../../services/navigation";
import useNavigationStore from "../../stores/use-navigation-store";
import { eShowMergeDialog } from "../../utils/events";

/**
 * Opens the only conflicted note directly, or the list when there are several.
 */
export const openConflicts = async () => {
  const notes = await db.notes.conflicted.items();
  if (!notes.length) return;

  const onList =
    useNavigationStore.getState().currentRoute === "ConflictedNotes";
  if (notes.length > 1) {
    if (!onList) Navigation.navigate("ConflictedNotes", {});
    return;
  }

  if (onList) Navigation.goBack();
  eSendEvent(eShowMergeDialog, notes[0]);
};
