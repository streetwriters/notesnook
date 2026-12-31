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

import {
  GroupHeader,
  GroupingByIdKey,
  GroupingKey,
  GroupOptions,
  ItemType,
  Item,
  VirtualizedGrouping
} from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { RefObject, useEffect, useState } from "react";
import { FlatList, View } from "react-native";
import { Radius, Spacing } from "../../../common/design/spacing";
import { useIsCompactModeEnabled } from "../../../hooks/use-is-compact-mode-enabled";
import { presentSheet } from "../../../services/event-manager";
import SettingsService from "../../../services/settings";
import { RouteName } from "../../../stores/use-navigation-store";
import Sort from "../../sheets/sort";
import { IconButton } from "../../ui/icon-button";
import Paragraph from "../../ui/typography/paragraph";


type SectionHeaderProps = {
  item: GroupHeader;
  index: number;
  dataType: ItemType;
  color?: string;
  screen?: RouteName;
  groupOptions: GroupOptions;
  group: GroupingKey;
  groupId?: string;
  type?: GroupingByIdKey;
  itemCount?: number;
  data?: VirtualizedGrouping<Item>;
  ref?: RefObject<FlatList>;
};

export const SectionHeader = React.memo<
  React.FunctionComponent<SectionHeaderProps>
>(
  function SectionHeader({
    item,
    index,
    dataType,
    color,
    screen,
    groupOptions,
    group,
    itemCount,
    groupId,
    type,
    data,
    ref
  }: SectionHeaderProps) {
    const { colors } = useThemeColors("list");
    const isCompactModeEnabled = useIsCompactModeEnabled(
      dataType as "note" | "notebook" | "searchResult"
    );
    const [groupCount, setGroupCount] = useState<number>();

    useEffect(() => {
      if (dataType !== "reminder") return;
      let cancelled = false;
      data?.groups?.().then((groups) => {
        if (cancelled) return;
        const position = groups.findIndex(
          (group) => group.group.title === item.title
        );
        if (position === -1) return;
        setGroupCount(
          (groups[position + 1]?.index ?? data.length) - groups[position].index
        );
      });
      return () => {
        cancelled = true;
      };
    }, [data, data?.length, dataType, item.title]);

    return (
      <View
        style={{
          width: "100%",
          paddingHorizontal: Spacing.LEVEL_3,
          marginBottom:
            dataType === "reminder" ? Spacing.LEVEL_2 : Spacing.LEVEL_1,
          marginTop:
            index === 0
              ? 0
              : dataType === "reminder"
                ? Spacing.LEVEL_0
                : Spacing.LEVEL_3
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            width: "100%",
            alignSelf: "center",
            justifyContent: "space-between"
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: Spacing.LEVEL_0_6
            }}
          >
            <Paragraph
              fontSize="SM"
              fontFamily="MEDIUM"
              style={{
                alignSelf: "center",
                textAlignVertical: "center"
              }}
              color={colors.primary.accent}
            >
              {!item.title || item.title === ""
                ? screen === "Search"
                  ? strings.results(itemCount || 0)
                  : strings.pinned()
                : item.title}
            </Paragraph>
            {dataType === "reminder" && groupCount !== undefined ? (
              <>
                <View
                  style={{
                    width: Spacing.LEVEL_0,
                    height: Spacing.LEVEL_0,
                    borderRadius: 100,
                    backgroundColor: colors.primary.accent
                  }}
                />
                <Paragraph
                  fontSize="SM"
                  fontFamily="MEDIUM"
                  color={colors.primary.accent}
                >
                  {groupCount}
                </Paragraph>
              </>
            ) : null}
          </View>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: Spacing.LEVEL_1
            }}
          >
            {index === 0 ? (
              <>
                <IconButton
                  name={"sliders"}
                  iconFamily="notesnook"
                  color={colors.secondary.icon}
                  testID="icon-sort"
                  onPress={() => {
                    if (!screen) return;
                    presentSheet({
                      component: (
                        <Sort
                          screen={screen}
                          dataType={dataType}
                          type={type}
                          group={group}
                          groupId={groupId}
                          hideGroupOptions={
                            screen === "Reminders" || screen === "Search"
                          }
                          data={data}
                          ref={ref}
                        />
                      )
                    });
                  }}
                  style={{
                    width: 30,
                    height: 30,
                    borderWidth: 1,
                    borderRadius: Radius.XS_2,
                    borderColor: colors.primary.separator,
                    backgroundColor: colors.primary.background
                  }}
                  size={16}
                />
                <IconButton
                  hidden={
                    dataType === "reminder" ||
                    (dataType !== "note" &&
                      dataType !== "notebook" &&
                      screen !== "Notes" &&
                      screen !== "Search")
                  }
                  style={{
                    width: 30,
                    height: 30,
                    borderWidth: 1,
                    borderRadius: Radius.XXS,
                    borderColor: colors.secondary.border
                  }}
                  testID="icon-compact-mode"
                  color={colors.secondary.icon}
                  name={"view-list"}
                  iconFamily="notesnook"
                  onPress={() => {
                    SettingsService.set({
                      [dataType === "notebook"
                        ? "notebooksListMode"
                        : dataType === "searchResult"
                          ? "searchListMode"
                          : "notesListMode"]: !isCompactModeEnabled
                        ? "compact"
                        : "normal"
                    });
                  }}
                  type={isCompactModeEnabled ? "shade" : undefined}
                  size={16}
                />
              </>
            ) : null}
          </View>
        </View>
      </View>
    );
  },
  (prev, next) => {
    if (prev.item.title !== next.item.title) return false;
    if (next.dataType === "reminder" && prev.data !== next.data) return false;
    if (prev.itemCount !== next.itemCount) return false;
    if (prev.groupOptions?.groupBy !== next.groupOptions.groupBy) return false;
    if (prev.groupOptions?.sortDirection !== next.groupOptions.sortDirection)
      return false;
    if (prev.groupOptions?.sortBy !== next.groupOptions.sortBy) return false;

    return true;
  }
);
