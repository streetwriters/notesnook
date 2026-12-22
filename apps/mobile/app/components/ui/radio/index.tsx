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
import { View } from "react-native";
import AppIcon from "../AppIcon";

const SIZE = 16;
const RING_SIZE = 13;

export const Radio = ({ selected }: { selected: boolean }) => {
  const { colors } = useThemeColors();

  return selected ? (
    <AppIcon
      size={SIZE}
      name="radio-button"
      iconFamily="notesnook"
      color={[colors.selected.accent, colors.static.white]}
    />
  ) : (
    <View
      style={{
        width: RING_SIZE,
        height: RING_SIZE,
        margin: (SIZE - RING_SIZE) / 2,
        borderRadius: RING_SIZE,
        borderWidth: 1,
        borderColor: colors.disabled.icon
      }}
    />
  );
};
