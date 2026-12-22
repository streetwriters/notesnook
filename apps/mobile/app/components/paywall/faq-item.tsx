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
import React, { useState } from "react";
import { TouchableOpacity, View } from "react-native";
import { Radius, Spacing } from "../../common/design/spacing";
import AppIcon from "../ui/AppIcon";
import Heading from "../ui/typography/heading";
import Paragraph from "../ui/typography/paragraph";

export const FAQItem = (props: { question: string; answer: string }) => {
  const [expanded, setExpanded] = useState(false);
  const { colors } = useThemeColors();
  return (
    <TouchableOpacity
      style={{
        padding: Spacing.LEVEL_2,
        backgroundColor: colors.secondary.background,
        borderRadius: Radius.S,
        borderWidth: 1,
        borderColor: colors.primary.border,
        gap: Spacing.LEVEL_1_10
      }}
      activeOpacity={0.9}
      onPress={() => {
        setExpanded(!expanded);
      }}
      key={props.question}
    >
      <View
        style={{
          flexDirection: "row",
          width: "100%",
          alignItems: "center",
          justifyContent: "space-between",
          gap: Spacing.LEVEL_1_10
        }}
      >
        <Heading
          style={{
            flexShrink: 1
          }}
          fontSize="MD"
          lineHeight="120%"
        >
          {props.question}
        </Heading>
        <AppIcon
          name={expanded ? "caret-up" : "caret-down"}
          iconFamily="notesnook"
          color={colors.primary.icon}
          size={16}
        />
      </View>
      {expanded ? (
        <Paragraph fontSize="SM" lineHeight="120%">
          {props.answer}
        </Paragraph>
      ) : null}
    </TouchableOpacity>
  );
};
