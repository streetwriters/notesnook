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
import { ViewStyle } from "react-native";
import { Pressable } from "../ui/pressable";
import Paragraph from "../ui/typography/paragraph";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring
} from "react-native-reanimated";
import { Radius, Spacing } from "../../common/design/spacing";
import { AppFontSize } from "../../utils/size";
import AppIcon, { IconProps } from "../ui/AppIcon";

type TabBarButtonProps = {
  icon: string;
  iconFamily?: IconProps["iconFamily"];
  label?: string;
  onPress: () => void;
  isActive?: boolean;
  style?: ViewStyle;
  fitLabel?: boolean;
  testID?: string;
};

export const TabBarButton = ({
  icon,
  iconFamily = "notesnook",
  label,
  onPress,
  isActive = false,
  style,
  fitLabel = false,
  testID
}: TabBarButtonProps) => {
  const { colors } = useThemeColors();
  const scale = useSharedValue(1);

  const animatedIconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }]
  }));

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      onPressIn={() => {
        scale.value = withSpring(0.85, {
          damping: 100,
          mass: 1,
          overshootClamping: false
        });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, {
          damping: 100,
          mass: 1,
          overshootClamping: false
        });
      }}
      style={{
        borderRadius: 0,
        width: undefined,
        gap: label ? Spacing.LEVEL_1 : 0,
        backgroundColor: "transparent",
        borderWidth: 0,
        ...style
      }}
      type={"plain"}
    >
      <Animated.View
        style={[
          {
            backgroundColor: isActive ? colors.selected.background : undefined,
            borderRadius: Radius.XS,
            ...(fitLabel
              ? {
                  width: 30,
                  height: 30,
                  alignItems: "center" as const,
                  justifyContent: "center" as const
                }
              : { padding: Spacing.LEVEL_0_6 })
          },
          animatedIconStyle
        ]}
      >
        <AppIcon
          name={icon}
          iconFamily={iconFamily}
          color={isActive ? colors.selected.icon : colors.secondary.icon}
          size={AppFontSize.md}
        />
      </Animated.View>

      {label && (
        <Paragraph
          color={
            isActive ? colors.selected.paragraph : colors.primary.paragraph
          }
          fontSize={"XS"}
          fontFamily={isActive ? "MEDIUM" : undefined}
          numberOfLines={1}
          adjustsFontSizeToFit={fitLabel}
          minimumFontScale={fitLabel ? 0.8 : undefined}
        >
          {label}
        </Paragraph>
      )}
    </Pressable>
  );
};
