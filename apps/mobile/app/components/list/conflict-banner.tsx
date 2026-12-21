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
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { db } from "../../common/database";
import { Radius, Spacing } from "../../common/design/spacing";
import Navigation from "../../services/navigation";
import { useNoteStore } from "../../stores/use-notes-store";
import { hexToRGBA } from "../../utils/colors";
import { AppFontSize } from "../../utils/size";
import AppIcon from "../ui/AppIcon";
import { Pressable } from "../ui/pressable";
import Heading from "../ui/typography/heading";
import Paragraph from "../ui/typography/paragraph";

export const ConflictBanner = () => {
  const { colors } = useThemeColors();
  const notes = useNoteStore((state) => state.items);
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    db.notes.conflicted.count().then((value) => {
      if (!cancelled) setCount(value);
    });
    return () => {
      cancelled = true;
    };
  }, [notes]);

  return !count ? null : (
    <View
      style={{
        width: "100%",
        paddingHorizontal: Spacing.LEVEL_3,
        marginBottom: Spacing.LEVEL_4
      }}
    >
      <Pressable
        onPress={() => Navigation.navigate("ConflictedNotes", {})}
        type="plain"
        style={{
          paddingVertical: Spacing.LEVEL_3,
          paddingHorizontal: Spacing.LEVEL_2,
          backgroundColor: hexToRGBA(colors.error.paragraph, 0.1),
          borderRadius: Radius.S,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: Spacing.LEVEL_1,
          width: "100%"
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flexShrink: 1,
            gap: Spacing.LEVEL_1
          }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: Radius.XS,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.primary.background
            }}
          >
            <AppIcon
              name="warning-circle"
              iconFamily="notesnook"
              size={AppFontSize.md}
              color={colors.error.icon}
            />
          </View>

          <View
            style={{
              gap: Spacing.LEVEL_0_6,
              flexShrink: 1
            }}
          >
            <Heading
              fontSize="MD"
              fontFamily="MEDIUM"
              lineHeight="120%"
              color={colors.primary.heading}
              style={{ flexShrink: 1 }}
            >
              {/* TODO(strings) */}
              Conflict detected
            </Heading>
            <Paragraph color={colors.primary.paragraph} fontSize="SM">
              {/* TODO(strings) */}A note was edited on another device. Review
              it to resolve.
            </Paragraph>
          </View>
        </View>

        <View
          style={{
            backgroundColor: colors.error.background,
            borderWidth: 1,
            borderColor: colors.error.border,
            borderRadius: Radius.S,
            paddingHorizontal: Spacing.LEVEL_2,
            paddingVertical: Spacing.LEVEL_1_10
          }}
        >
          <Heading
            fontSize="SM"
            lineHeight="120%"
            color={colors.error.paragraph}
          >
            {/* TODO(strings) */}
            Review
          </Heading>
        </View>
      </Pressable>
    </View>
  );
};
