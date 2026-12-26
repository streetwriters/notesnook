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

import { getFormattedDate } from "@notesnook/common";
import { Notebook } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React from "react";
import { View } from "react-native";
import { AppFontSize } from "../../../utils/size";
import { Spacing } from "../../../common/design/spacing";
import AppIcon from "../../ui/AppIcon";
import { Properties } from "../../properties";
import Heading from "../../ui/typography/heading";
import Paragraph from "../../ui/typography/paragraph";
import { IconButton } from "../../ui/icon-button";
import { Pressable } from "../../ui/pressable";
import LineSeparator from "../../ui/seperator/line-separator";
import NotebookScreen from "../../../screens/notebook";
import { db } from "../../../common/database";

export const NotebookHeader = ({
  notebook,
  totalNotes = 0,
  breadcrumbs
}: {
  notebook: Notebook;
  totalNotes: number;
  breadcrumbs: { id: string; title: string }[];
}) => {
  const { colors } = useThemeColors();
  const crumbTextStyle = {
    fontSize: AppFontSize.sm,
    color: colors.primary.paragraph
  };

  const separator = (
    <AppIcon
      name="chevron-right"
      size={AppFontSize.sm}
      color={colors.secondary.icon}
    />
  );

  return (
    <>
      <View style={{ paddingTop: Spacing.LEVEL_3 }}>
        <LineSeparator />
      </View>
      <View
        style={{
          width: "100%",
          padding: Spacing.LEVEL_3,
          marginBottom: Spacing.LEVEL_3,
          gap: Spacing.LEVEL_2,
          backgroundColor: colors.selected.background
        }}
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-start"
          }}
        >
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              flexWrap: "wrap",
              gap: Spacing.LEVEL_0
            }}
          >
            <Paragraph style={crumbTextStyle}>{strings.notebooks()}</Paragraph>
            {breadcrumbs?.map((item) => (
              <React.Fragment key={item.id}>
                {separator}
                <Pressable
                  onPress={async () => {
                    const parent = await db.notebooks.notebook(item.id);
                    if (!parent) return;
                    NotebookScreen.navigate(parent, true);
                  }}
                  style={{
                    width: undefined,
                    paddingHorizontal: 0,
                    alignItems: "center"
                  }}
                >
                  <Paragraph style={crumbTextStyle}>{item.title}</Paragraph>
                </Pressable>
              </React.Fragment>
            ))}
            {separator}
            <Paragraph style={crumbTextStyle}>{notebook.title}</Paragraph>
          </View>

          <IconButton
            name="dots-vertical"
            size={AppFontSize.xl}
            color={colors.primary.icon}
            onPress={() => {
              Properties.present(notebook);
            }}
          />
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: Spacing.LEVEL_1
          }}
        >
          <AppIcon
            name="book"
            iconFamily="notesnook"
            size={AppFontSize.xl}
            color={colors.primary.icon}
          />
          <Heading
            fontSize="XL"
            lineHeight="120%"
            color={colors.primary.heading}
            style={{ flexShrink: 1 }}
          >
            {notebook.title}
          </Heading>
        </View>

        {notebook.description ? (
          <Paragraph style={crumbTextStyle}>{notebook.description}</Paragraph>
        ) : null}

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: Spacing.LEVEL_0_6
          }}
        >
          <AppIcon
            name="calendar"
            iconFamily="notesnook"
            size={AppFontSize.sm}
            color={colors.secondary.paragraph}
          />
          <Paragraph style={crumbTextStyle}>
            {`${getFormattedDate(notebook.dateModified, "date")} · ${strings.notes(totalNotes || 0)}`}
          </Paragraph>
        </View>
      </View>
    </>
  );
};
