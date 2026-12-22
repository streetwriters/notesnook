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
import { useWindowDimensions, View } from "react-native";
import { ScrollView } from "react-native-actions-sheet";
import { Radius, Spacing } from "../../../common/design/spacing";
import { IconProps } from "../../ui/AppIcon";
import { Pressable } from "../../ui/pressable";
import { Radio } from "../../ui/radio";
import Paragraph from "../../ui/typography/paragraph";
import { SheetHeader } from "../sheet-header";

type OptionItemProps = {
  title: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
};

export function OptionItem({
  title,
  description,
  selected,
  onPress
}: OptionItemProps) {
  const { colors } = useThemeColors();
  const emphasized = selected || !!description;

  return (
    <Pressable
      type={selected ? "selected" : "transparent"}
      onPress={onPress}
      style={{
        width: "100%",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: Spacing.LEVEL_1,
        paddingHorizontal: Spacing.LEVEL_2,
        paddingVertical: Spacing.LEVEL_1_10,
        borderRadius: Radius.XS,
        borderWidth: 1,
        borderColor: selected ? colors.selected.accent : colors.secondary.border
      }}
    >
      <View style={{ flex: 1, gap: Spacing.LEVEL_0_6 }}>
        <Paragraph
          fontFamily={emphasized ? "MEDIUM" : "REGULAR"}
          fontSize="SM"
          lineHeight="100%"
          color={emphasized ? colors.primary.heading : colors.primary.paragraph}
        >
          {title}
        </Paragraph>
        {description ? (
          <Paragraph fontSize="XS" lineHeight="100%">
            {description}
          </Paragraph>
        ) : null}
      </View>

      <Radio selected={selected} />
    </Pressable>
  );
}

type OptionSheetProps<T> = {
  title: string;
  description: string;
  icon: string;
  iconFamily?: IconProps["iconFamily"];
  iconColor?: IconProps["color"];
  options: readonly T[];
  value: T;
  formatOption: (item: T) => string;
  formatOptionDescription?: (item: T) => string;
  onChange: (item: T) => void;
};

export function OptionSheet<T extends string | number>({
  title,
  description,
  icon,
  iconFamily,
  iconColor,
  options,
  value,
  formatOption,
  formatOptionDescription,
  onChange
}: OptionSheetProps<T>) {
  const { height } = useWindowDimensions();

  return (
    <ScrollView
      style={{
        maxHeight: height * 0.8
      }}
      contentContainerStyle={{
        paddingHorizontal: Spacing.LEVEL_2
      }}
    >
      <SheetHeader
        title={title}
        description={description}
        icon={icon}
        iconFamily={iconFamily}
        iconColor={iconColor}
      />

      <View
        style={{
          gap: Spacing.LEVEL_2
        }}
      >
        {options.map((item) => (
          <OptionItem
            key={item}
            title={formatOption(item)}
            description={formatOptionDescription?.(item)}
            selected={value === item}
            onPress={() => onChange(item)}
          />
        ))}
      </View>
    </ScrollView>
  );
}

export default OptionSheet;
