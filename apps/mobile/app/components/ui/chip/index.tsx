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
import { FontSizes } from "../../../common/design/font";
import { Spacing } from "../../../common/design/spacing";
import AppIcon from "../AppIcon";
import Paragraph from "../typography/paragraph";

export const Chip = ({
  label,
  icon,
  backgroundColor
}: {
  label: string;
  icon?: string;
  backgroundColor?: string;
}) => {
  const { colors } = useThemeColors();

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: Spacing.LEVEL_0_6,
        maxWidth: "100%",
        borderRadius: 100,
        paddingHorizontal: Spacing.LEVEL_1,
        paddingVertical: Spacing.LEVEL_0,
        backgroundColor: backgroundColor || colors.secondary.background
      }}
    >
      {icon ? (
        <AppIcon
          name={icon}
          iconFamily="notesnook"
          size={FontSizes.XS}
          color={colors.secondary.icon}
        />
      ) : null}
      <Paragraph
        numberOfLines={1}
        fontSize="XS"
        fontFamily="MEDIUM"
        color={colors.primary.paragraph}
        style={{ flexShrink: 1 }}
      >
        {label}
      </Paragraph>
    </View>
  );
};
