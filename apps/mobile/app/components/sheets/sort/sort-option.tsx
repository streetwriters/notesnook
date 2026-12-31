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

import { SortOptions } from "@notesnook/core";
import { useThemeColors } from "@notesnook/theme";
import React from "react";
import { View } from "react-native";
import { Radius, Spacing } from "../../../common/design/spacing";
import { Button } from "../../ui/button";
import { Pressable } from "../../ui/pressable";
import { Radio } from "../../ui/radio";
import Paragraph from "../../ui/typography/paragraph";

type SortDirection = SortOptions["sortDirection"];

type SortOptionProps = {
  title: string;
  selected: boolean;
  direction?: SortDirection;
  ascendingTitle: string;
  descendingTitle: string;
  bordered?: boolean;
  onSelect: () => void;
  onChangeDirection: (direction: SortDirection) => void;
};

export const SortOption = ({
  title,
  selected,
  direction,
  ascendingTitle,
  descendingTitle,
  bordered,
  onSelect,
  onChangeDirection
}: SortOptionProps) => {
  const { colors } = useThemeColors();

  return (
    <View style={{ gap: Spacing.LEVEL_2 }}>
      <Pressable
        type={selected ? "selected" : "secondary-outline"}
        style={{
          width: "100%",
          justifyContent: "space-between",
          alignItems: "center",
          flexDirection: "row",
          borderRadius: Radius.XS,
          ...(bordered && selected
            ? { borderWidth: 1, borderColor: colors.selected.accent }
            : {}),
          paddingHorizontal: Spacing.LEVEL_2,
          paddingVertical: Spacing.LEVEL_2
        }}
        onPress={onSelect}
      >
        <Paragraph
          color={selected ? colors.primary.heading : colors.primary.paragraph}
          fontFamily={selected ? "MEDIUM" : "REGULAR"}
        >
          {title}
        </Paragraph>

        <Radio selected={selected} />
      </Pressable>

      {selected ? (
        <View
          style={{
            backgroundColor: colors.secondary.background,
            borderRadius: Radius.S_2,
            padding: Spacing.LEVEL_1,
            flexDirection: "row",
            gap: Spacing.LEVEL_2
          }}
        >
          <Button
            style={{ flexGrow: 1, borderRadius: Radius.XS }}
            type={direction === "asc" ? "accent" : "plain"}
            title={ascendingTitle}
            onPress={() => onChangeDirection("asc")}
          />
          <Button
            style={{ flexGrow: 1, borderRadius: Radius.XS }}
            type={direction === "desc" ? "accent" : "plain"}
            title={descendingTitle}
            onPress={() => onChangeDirection("desc")}
          />
        </View>
      ) : null}
    </View>
  );
};
