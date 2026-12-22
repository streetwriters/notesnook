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
import AppIcon from "../../ui/AppIcon";
import { StateIllustration } from "../../ui/state-view";
import Heading from "../../ui/typography/heading";
import Paragraph from "../../ui/typography/paragraph";

type StatusHeaderProps = {
  title?: string;
  description?: React.ReactNode;
  icon?: string;
  iconColor?: string;
  iconBackground?: string;
  iconPadding?: number;
  accentIcon?: boolean;
  success?: boolean;
  /** Wider gaps with a muted description. */
  relaxed?: boolean;
};

export const StatusHeader = ({
  title,
  description,
  icon = "check",
  iconColor,
  iconBackground,
  iconPadding = Spacing.LEVEL_2,
  accentIcon,
  success,
  relaxed
}: StatusHeaderProps) => {
  const { colors } = useThemeColors();

  return (
    <View
      style={{
        alignItems: "center",
        gap: success
          ? Spacing.LEVEL_4
          : relaxed
            ? Spacing.LEVEL_3
            : Spacing.LEVEL_2
      }}
    >
      {success ? (
        <StateIllustration icon={icon} size={93} iconSize={16} />
      ) : (
        <View
          style={{
            padding: iconPadding,
            borderRadius: Radius.XS,
            backgroundColor: iconBackground || colors.secondary.background
          }}
        >
          <AppIcon
            name={icon}
            iconFamily="notesnook"
            size={16}
            color={
              iconColor ||
              (accentIcon ? colors.primary.accent : colors.primary.icon)
            }
          />
        </View>
      )}

      <View
        style={{
          alignItems: "center",
          gap: relaxed ? Spacing.LEVEL_3 : Spacing.LEVEL_0_6
        }}
      >
        <Heading fontSize="XL" style={{ textAlign: "center" }}>
          {title}
        </Heading>
        <Paragraph
          fontSize="SM"
          lineHeight="130%"
          selectable
          color={relaxed ? colors.secondary.paragraph : undefined}
          style={{ textAlign: "center" }}
        >
          {description}
        </Paragraph>
      </View>
    </View>
  );
};

export default StatusHeader;
