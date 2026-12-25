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
import { View, ViewStyle } from "react-native";
import { Radius, Spacing } from "../../../common/design/spacing";
import AppIcon from "../AppIcon";
import { Pressable } from "../pressable";
import Paragraph from "../typography/paragraph";

export type Segment<T extends string> = {
  id: T;
  title: string;
  icon?: string;
  iconOnly?: boolean;
};

type SegmentedControlProps<T extends string> = {
  segments: Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: ViewStyle;
};

export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  style
}: SegmentedControlProps<T>) {
  const { colors } = useThemeColors();

  return (
    <View
      style={{
        flexDirection: "row",
        gap: 2,
        padding: 3,
        borderRadius: Radius.S,
        backgroundColor: colors.secondary.background,
        ...style
      }}
    >
      {segments.map((segment) => {
        const selected = segment.id === value;
        return (
          <Pressable
            key={segment.id}
            type={selected ? "accent" : "transparent"}
            onPress={() => onChange(segment.id)}
            accessibilityLabel={segment.title}
            accessibilityState={{ selected }}
            style={{
              width: undefined,
              ...(segment.icon && !segment.iconOnly
                ? { flexGrow: 0, flexBasis: "auto" }
                : { flex: 1 }),
              flexDirection: "row",
              gap: Spacing.LEVEL_0_6,
              paddingHorizontal: segment.iconOnly ? 0 : Spacing.LEVEL_2,
              paddingVertical: Spacing.LEVEL_1,
              borderRadius: Radius.XS
            }}
          >
            {segment.icon ? (
              <AppIcon
                name={segment.icon}
                iconFamily="notesnook"
                size={16}
                color={
                  selected
                    ? colors.primary.accentForeground
                    : colors.primary.icon
                }
              />
            ) : null}
            {segment.iconOnly ? null : (
              <Paragraph
                fontFamily="MEDIUM"
                fontSize="SM"
                numberOfLines={1}
                style={{ lineHeight: 16 }}
                color={
                  selected
                    ? colors.primary.accentForeground
                    : colors.primary.paragraph
                }
              >
                {segment.title}
              </Paragraph>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export default SegmentedControl;
