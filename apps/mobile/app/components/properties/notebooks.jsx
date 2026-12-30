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
import { db } from "../../common/database";
import { FontSizes } from "../../common/design/font";
import { Radius, Spacing } from "../../common/design/spacing";
import NotebookScreen from "../../screens/notebook";
import { presentSheet } from "../../services/event-manager";
import Navigation from "../../services/navigation";
import { AppFontSize } from "../../utils/size";
import AppIcon from "../ui/AppIcon";
import { Button } from "../ui/button";
import { IconButton } from "../ui/icon-button";
import { Pressable } from "../ui/pressable";
import Heading from "../ui/typography/heading";
import Paragraph from "../ui/typography/paragraph";
import { strings } from "@notesnook/intl";

export default function Notebooks({ notebooks, close, full, noteId }) {
  const { colors } = useThemeColors();

  const navigateNotebook = async (id) => {
    let item = await db.notebooks.notebook(id);
    if (!item) return;
    NotebookScreen.navigate(item, true);
  };

  const renderItem = (item) => (
    <Pressable
      key={item.id}
      onPress={() => {
        navigateNotebook(item.id);
        close();
      }}
      type={full ? "transparent" : "secondary"}
      style={{
        justifyContent: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: Spacing.LEVEL_1,
        padding: Spacing.LEVEL_2,
        borderRadius: Radius.XS
      }}
    >
      <AppIcon
        name="book"
        iconFamily="notesnook"
        color={colors.primary.icon}
        size={FontSizes.MD}
      />
      <Paragraph
        numberOfLines={1}
        fontFamily="MEDIUM"
        color={colors.primary.heading}
        style={{ flexShrink: 1 }}
      >
        {item.title}
      </Paragraph>
    </Pressable>
  );

  return notebooks.length === 0 ? null : (
    <View
      style={{
        gap: full ? 0 : Spacing.LEVEL_1,
        ...(full
          ? {
              paddingHorizontal: Spacing.LEVEL_3,
              paddingVertical: Spacing.LEVEL_1
            }
          : undefined)
      }}
    >
      {full ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingRight: Spacing.LEVEL_0_6,
            marginBottom: Spacing.LEVEL_2
          }}
        >
          <Heading fontSize="XL" lineHeight="120%" fontFamily="SEMI_BOLD">
            {strings.notebooks()}
          </Heading>
          <IconButton
            size={AppFontSize.md}
            padding={Spacing.LEVEL_1}
            name="plus"
            onPress={() => {
              Navigation.navigate("LinkNotebooks", { noteIds: [noteId] });
              close();
            }}
          />
        </View>
      ) : null}

      {full ? notebooks.map(renderItem) : notebooks.slice(0, 1).map(renderItem)}

      {notebooks.length > 1 && !full ? (
        <Button
          title={strings.viewAllLinkedNotebooks()}
          fontSize={FontSizes.XS}
          fontFamily="MEDIUM"
          buttonType={{ text: colors.primary.accent }}
          style={{
            alignSelf: "flex-end",
            paddingHorizontal: 0,
            paddingVertical: 0,
            backgroundColor: "transparent"
          }}
          type="plain"
          textStyle={{
            textDecorationLine: "underline"
          }}
          hitSlop={{ top: Spacing.LEVEL_1, bottom: Spacing.LEVEL_1 }}
          onPress={() => {
            presentSheet({
              context: "properties",
              component: (ref, innerClose) => (
                <Notebooks
                  notebooks={notebooks}
                  full={true}
                  noteId={noteId}
                  close={() => {
                    innerClose();
                    close();
                  }}
                />
              )
            });
          }}
        />
      ) : undefined}
    </View>
  );
}
