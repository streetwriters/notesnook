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

import { useThemeColors } from "@notesnook/theme";
import React from "react";
import { useGroupOptions } from "../../hooks/use-group-options";
import { presentSheet } from "../../services/event-manager";
import Sort from "../sheets/sort";
import { AppFontSize } from "../../utils/size";
import { IconButton } from "../ui/icon-button";

export const SideMenuSortButton = ({ type }: { type: "notebook" | "tag" }) => {
  const { colors } = useThemeColors();
  const group = type === "notebook" ? "notebooks" : "tags";
  const groupOptions = useGroupOptions(group);

  return (
    <IconButton
      testID="sidebar-sort-button"
      name={
        groupOptions?.sortDirection === "asc"
          ? "sort-ascending"
          : "sort-descending"
      }
      iconFamily="notesnook"
      color={colors.secondary.icon}
      size={AppFontSize.md}
      onPress={() => {
        presentSheet({
          component: (
            <Sort dataType={type} type={type} group={group} hideGroupOptions />
          )
        });
      }}
    />
  );
};
