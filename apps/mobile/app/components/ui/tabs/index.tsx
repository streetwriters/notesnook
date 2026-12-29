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
import { Button } from "../button";

const TAB_WIDTH = 121;

export const Tabs = ({
  tabs,
  selected,
  onChange,
  fill,
  style
}: {
  tabs: string[];
  selected: number;
  onChange: (index: number) => void;
  fill?: boolean;
  style?: ViewStyle;
}) => {
  const { colors } = useThemeColors();

  return (
    <View
      style={[
        {
          flexDirection: "row",
          gap: Spacing.LEVEL_2,
          backgroundColor: colors.secondary.background,
          padding: Spacing.LEVEL_1,
          borderRadius: Radius.S_2
        },
        style
      ]}
    >
      {tabs.map((label, index) => (
        <Button
          key={label}
          title={label}
          type={selected === index ? "accent" : "plain"}
          style={{
            flex: fill ? 1 : undefined,
            width: fill ? undefined : TAB_WIDTH,
            paddingHorizontal: Spacing.LEVEL_1,
            borderRadius: Radius.XS
          }}
          onPress={() => onChange(index)}
        />
      ))}
    </View>
  );
};
