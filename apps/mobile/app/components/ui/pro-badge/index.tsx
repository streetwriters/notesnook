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

import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React from "react";
import { View } from "react-native";
import { Radius, Spacing } from "../../../common/design/spacing";
import AppIcon from "../AppIcon";
import Paragraph from "../typography/paragraph";

export const ProBadge = ({ showLabel = true }: { showLabel?: boolean }) => {
  const { colors } = useThemeColors();

  return (
    <View
      style={{
        paddingVertical: Spacing.LEVEL_0,
        paddingHorizontal: Spacing.LEVEL_1,
        borderRadius: Radius.LG,
        backgroundColor: colors.primary.accent,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "row",
        gap: Spacing.LEVEL_0
      }}
    >
      <AppIcon
        color={colors.static.orange}
        size={10}
        name="crown-simple"
        iconFamily="notesnook"
      />
      {showLabel ? (
        <Paragraph
          color={colors.primary.accentForeground}
          fontSize="XXS"
          fontFamily="MEDIUM"
          lineHeight="100%"
        >
          {strings.pro()}
        </Paragraph>
      ) : null}
    </View>
  );
};
