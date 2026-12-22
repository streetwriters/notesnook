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
import { Radius, Spacing } from "../../../common/design/spacing";
import AppIcon, { IconProps } from "../../ui/AppIcon";
import LineSeparator from "../../ui/seperator/line-separator";
import Heading from "../../ui/typography/heading";
import Paragraph from "../../ui/typography/paragraph";

type SheetHeaderProps = {
  title?: string;
  description?: string;
  icon?: string;
  iconFamily?: IconProps["iconFamily"];
  iconColor?: IconProps["color"];
  iconBackground?: string;
  leading?: React.ReactNode;
  separator?: boolean;
};

export const SheetHeader = ({
  title,
  description,
  icon,
  iconFamily = "notesnook",
  iconColor,
  iconBackground,
  leading,
  separator = true
}: SheetHeaderProps) => {
  const { colors } = useThemeColors();

  return (
    <View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          gap: Spacing.LEVEL_1
        }}
      >
        {leading}
        {icon ? (
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: Radius.XS,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: iconBackground || colors.secondary.background
            }}
          >
            <AppIcon
              name={icon}
              iconFamily={iconFamily}
              size={16}
              color={iconColor || colors.primary.icon}
            />
          </View>
        ) : null}

        <View
          style={{
            flex: 1,
            gap: Spacing.LEVEL_0_6
          }}
        >
          <Heading fontSize="XL">{title}</Heading>
          {description ? (
            <Paragraph fontSize="SM" lineHeight="120%">
              {description}
            </Paragraph>
          ) : null}
        </View>
      </View>

      {separator ? <LineSeparator paddingVertical={Spacing.LEVEL_3} /> : null}
    </View>
  );
};

export default SheetHeader;
