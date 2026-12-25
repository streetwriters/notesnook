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
import { Image, View, ViewStyle } from "react-native";
import AppIcon from "../../../components/ui/AppIcon";
import { getElevationStyle } from "../../../utils/elevation";

const BADGE_SIZE = 22;

type ProfileAvatarProps = {
  size: number;
  uri?: string;
  badgeStyle: Pick<ViewStyle, "right" | "bottom">;
};

export const ProfileAvatar = ({
  size,
  uri,
  badgeStyle
}: ProfileAvatarProps) => {
  const { colors } = useThemeColors();

  return (
    <View
      style={{
        width: size,
        height: size
      }}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{
            width: size,
            height: size,
            borderRadius: size
          }}
        />
      ) : (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.tertiary.background
          }}
        >
          <AppIcon
            name="user"
            iconFamily="notesnook"
            size={size * 0.4}
            color={colors.primary.icon}
          />
        </View>
      )}

      <View
        style={{
          position: "absolute",
          width: BADGE_SIZE,
          height: BADGE_SIZE,
          borderRadius: BADGE_SIZE,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.primary.background,
          ...getElevationStyle(3),
          ...badgeStyle
        }}
      >
        <AppIcon
          name="mode-edit"
          iconFamily="notesnook"
          size={14}
          color={colors.primary.icon}
        />
      </View>
    </View>
  );
};
