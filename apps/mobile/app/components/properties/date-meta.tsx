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
import { Item, Note } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { useState } from "react";
import { TouchableOpacity, View } from "react-native";
import { db } from "../../common/database";
import { Radius, Spacing } from "../../common/design/spacing";
import { presentDateTimePicker } from "../date-time-picker";
import AppIcon from "../ui/AppIcon";
import Paragraph from "../ui/typography/paragraph";
import { AppFontSize } from "../../utils/size";
const TRASH_DATE_ORDER = [
  "dateCreated",
  "dateEdited",
  "dateModified",
  "dateDeleted"
];

export const DateMeta = ({
  item,
  compact
}: {
  item: Item;
  compact?: boolean;
}) => {
  const { colors } = useThemeColors();
  const [dateCreated, setDateCreated] = useState(item.dateCreated);

  const editDateCreated = () => {
    presentDateTimePicker({
      context: "properties",
      mode: "datetime",
      title: strings.changeCreatedDate(),
      description: strings.changeCreatedDateDesc(),
      confirmText: strings.change(),
      date: new Date(dateCreated),
      maxDate: new Date((item as Note).dateEdited),
      onConfirm: async (date) => {
        await db.notes.add({
          id: item.id,
          dateCreated: date.getTime()
        });
        setDateCreated(date.getTime());
      }
    });
  };

  function getDateMeta() {
    const keys = Object.keys(item);
    if (keys.includes("dateEdited"))
      keys.splice(
        keys.findIndex((k) => k === "dateModified"),
        1
      );
    const dateKeys = keys.filter(
      (key) => key.startsWith("date") && key !== "date"
    );
    return item.type === "trash"
      ? dateKeys.sort(
          (a, b) => TRASH_DATE_ORDER.indexOf(a) - TRASH_DATE_ORDER.indexOf(b)
        )
      : dateKeys;
  }

  const renderItem = (key: string) =>
    !item[key as keyof Item] ? null : (
      <TouchableOpacity
        key={key}
        activeOpacity={1}
        onPress={
          item.type !== "note" || key !== "dateCreated"
            ? undefined
            : editDateCreated
        }
        style={{
          flexDirection: "row",
          ...(compact ? { flex: 1 } : { width: "48.5%" }),
          justifyContent: "space-between",
          backgroundColor: colors.secondary.background,
          borderRadius: Radius.XS,
          padding: compact ? Spacing.LEVEL_1 : Spacing.LEVEL_2,
          gap: Spacing.LEVEL_1,
          alignItems: "center"
        }}
      >
        <View
          style={{
            gap: compact ? Spacing.LEVEL_0_6 : Spacing.LEVEL_1
          }}
        >
          <Paragraph
            fontSize="XS"
            lineHeight={compact ? "100%" : undefined}
            color={colors.secondary.paragraph}
          >
            {item.type === "reminder" && key === "dateModified"
              ? strings.lastEdited()
              : strings.dateDescFromKey(
                  key as
                    | "dateDeleted"
                    | "dateEdited"
                    | "dateModified"
                    | "dateCreated"
                    | "dateUploaded"
                )}
          </Paragraph>
          <Paragraph
            fontSize="XS"
            lineHeight={compact ? "100%" : undefined}
            color={
              compact && item.type !== "trash"
                ? colors.primary.paragraph
                : colors.primary.heading
            }
            fontFamily="MEDIUM"
          >
            {getFormattedDate(
              key === "dateCreated"
                ? dateCreated
                : (item[key as keyof Item] as string),
              item.type === "note" ||
                item.type === "reminder" ||
                item.type === "trash"
                ? "date"
                : "date-time"
            )}
          </Paragraph>
        </View>

        {key === "dateCreated" && item.type === "note" ? (
          <>
            <AppIcon
              name="edit-pencil"
              size={AppFontSize.md}
              iconFamily="notesnook"
            />
          </>
        ) : null}
      </TouchableOpacity>
    );

  return (
    <View
      style={{
        flexDirection: "row",
        gap: Spacing.LEVEL_2
      }}
    >
      {getDateMeta().map(renderItem)}
    </View>
  );
};
