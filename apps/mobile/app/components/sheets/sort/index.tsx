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
  GroupingByIdKey,
  GroupHeader,
  GroupingKey,
  GroupOptions,
  Item,
  ItemType,
  SortOptions,
  VirtualizedGrouping
} from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import {
  getGroupOptions,
  setGroupOptionsById
} from "../../../hooks/use-group-options";
import React, { RefObject, useEffect, useRef, useState } from "react";
import { FlatList, View } from "react-native";
import { ScrollView } from "react-native-actions-sheet";
import { eSendEvent } from "../../../services/event-manager";
import { RouteName } from "../../../stores/use-navigation-store";
import { useNotebookStore } from "../../../stores/use-notebook-store";
import { useTagStore } from "../../../stores/use-tag-store";
import { GROUP, SORT } from "../../../utils/constants";
import { eGroupOptionsUpdated, refreshNotesPage } from "../../../utils/events";
import { AppFontSize } from "../../../utils/size";
import AppIcon from "../../ui/AppIcon";
import { Pressable } from "../../ui/pressable";
import Heading from "../../ui/typography/heading";
import Paragraph from "../../ui/typography/paragraph";
import Navigation from "../../../services/navigation";
import { Radius, Spacing } from "../../../common/design/spacing";
import { useMessageStore } from "../../../stores/use-message-store";

const SectionLabel = ({ children }: { children: string }) => {
  const { colors } = useThemeColors();
  return (
    <Paragraph
      fontSize="XS"
      fontFamily="MEDIUM"
      color={colors.primary.accent}
      style={{ paddingHorizontal: Spacing.LEVEL_2 }}
    >
      {children}
    </Paragraph>
  );
};

const SortRow = ({
  label,
  selected,
  onPress
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) => {
  const { colors } = useThemeColors();
  return (
    <Pressable
      type={selected ? "selected" : "transparent"}
      style={{
        width: "100%",
        justifyContent: "space-between",
        alignItems: "center",
        flexDirection: "row",
        borderRadius: Radius.XS,
        borderWidth: 0,
        padding: Spacing.LEVEL_1
      }}
      onPress={onPress}
    >
      <Paragraph
        fontSize="MD"
        fontFamily="REGULAR"
        color={colors.primary.heading}
      >
        {label}
      </Paragraph>
      <View
        style={{
          width: 16,
          height: 16,
          borderRadius: 4,
          borderWidth: 1,
          borderColor: selected ? colors.primary.accent : colors.disabled.icon,
          backgroundColor: selected ? colors.primary.accent : "transparent",
          alignItems: "center",
          justifyContent: "center"
        }}
      >
        {selected ? (
          <AppIcon
            name="check"
            size={12}
            color={colors.primary.accentForeground}
          />
        ) : null}
      </View>
    </Pressable>
  );
};

const Sort = ({
  dataType,
  screen,
  hideGroupOptions,
  group: groupType,
  groupId,
  type,
  hideJumpToSection,
  ref,
  data
}: {
  dataType: ItemType;
  type?: GroupingByIdKey;
  screen?: RouteName;
  group: GroupingKey;
  hideGroupOptions?: boolean;
  groupId?: string;
  hideJumpToSection?: boolean;
  data?: VirtualizedGrouping<Item>;
  ref?: RefObject<FlatList>;
}) => {
  const { colors } = useThemeColors();
  const [groups, setGroups] = useState<
    {
      index: number;
      group: GroupHeader;
    }[]
  >();
  const offsets = useRef<number[]>([]);
  const scrollRef = useRef<RefObject<FlatList>>(undefined);
  const [currentIndex, setCurrentIndex] = useState(0);
  const currentScrollPosition = useRef(0);

  const [groupOptions, setGroupOptions] = useState(
    getGroupOptions(groupType, groupId, type)
  );

  const getSortButtonTitle = (type: "asc" | "desc") => {
    const { groupBy, sortBy } = groupOptions || {};
    const isAlphabetical = groupBy === "abc" || sortBy === "title";
    const isDueDate = sortBy === "dueDate";
    const isRelevance = sortBy === "relevance";

    if (type === "asc") {
      if (isAlphabetical) return strings.aToZ();
      if (isDueDate) return strings.earliestFirst();
      if (isRelevance) return strings.leastRelevantFirst();
      return strings.oldestFirst();
    } else {
      if (isAlphabetical) return strings.zToA();
      if (isDueDate) return strings.latestFirst();
      if (isRelevance) return strings.mostRelevantFirst();
      return strings.newestFirst();
    }
  };

  const updateGroupOptions = async (_groupOptions: GroupOptions) => {
    await setGroupOptionsById(groupType, _groupOptions, groupId, type);
    setGroupOptions(_groupOptions);
    setTimeout(() => {
      if (screen) Navigation.queueRoutesForUpdate(screen);
      if (dataType === "notebook") {
        useNotebookStore.getState().refresh();
      } else if (dataType === "tag") {
        useTagStore.getState().refresh();
      }
      eSendEvent(eGroupOptionsUpdated, groupType, groupId, type);
      eSendEvent(refreshNotesPage);
    }, 1);
  };

  useEffect(() => {
    data?.groups?.().then((groups) => {
      setGroups(groups);
      offsets.current = [];
      groups.map((item, index) => {
        let offset = 35 * index;
        let groupIndex = item.index;
        const messageState = useMessageStore.getState().message;
        const msgOffset = messageState?.visible ? 60 : 10;

        groupIndex = groupIndex + 1;
        groupIndex = groupIndex - (index + 1);
        offset = offset + groupIndex * 100 + msgOffset;
        offsets.current.push(offset);
      });

      const index = offsets.current?.findIndex((o, i) => {
        return (
          o <= currentScrollPosition.current + 100 &&
          offsets.current[i + 1] - 100 > currentScrollPosition.current
        );
      });

      setCurrentIndex(index < 0 ? 0 : index);
    });
  }, [data]);

  const onPress = (item: { index: number; group: GroupHeader }) => {
    scrollRef.current?.current?.scrollToIndex({
      index: item.index,
      animated: true
    });
    close();
  };

  useEffect(() => {
    data?.groups?.().then((groups) => {
      setGroups(groups);
      offsets.current = [];
      groups.map((item, index) => {
        let offset = 35 * index;
        let groupIndex = item.index;
        const messageState = useMessageStore.getState().message;
        const msgOffset = messageState?.visible ? 60 : 10;

        groupIndex = groupIndex + 1;
        groupIndex = groupIndex - (index + 1);
        offset = offset + groupIndex * 100 + msgOffset;
        offsets.current.push(offset);
      });

      const index = offsets.current?.findIndex((o, i) => {
        return (
          o <= currentScrollPosition.current + 100 &&
          offsets.current[i + 1] - 100 > currentScrollPosition.current
        );
      });

      setCurrentIndex(index < 0 ? 0 : index);
    });
  }, [data]);

  return (
    <ScrollView
      style={{
        width: "100%",
        backgroundColor: colors.primary.background,
        maxHeight: "100%"
      }}
      contentContainerStyle={{
        justifyContent: "space-between",
        gap: Spacing.LEVEL_3
      }}
      nestedScrollEnabled
      bounces={false}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: Spacing.LEVEL_2
        }}
      >
        <Heading fontSize="LG">{strings.sortBy()}</Heading>

        <Pressable
          type="plain"
          onPress={() => {
            updateGroupOptions({
              ...groupOptions,
              sortDirection:
                groupOptions?.sortDirection === "asc" ? "desc" : "asc"
            });
          }}
          style={{
            width: "auto",
            flexDirection: "row",
            alignItems: "center",
            gap: Spacing.LEVEL_1,
            borderWidth: 0
          }}
        >
          <AppIcon
            size={12}
            name={
              groupOptions?.sortDirection === "asc"
                ? "sort-ascending"
                : "sort-descending"
            }
            color={colors.secondary.icon}
          />
          <Paragraph fontSize="XS" color={colors.primary.paragraph}>
            {getSortButtonTitle(
              groupOptions?.sortDirection === "asc" ? "asc" : "desc"
            )}
          </Paragraph>
        </Pressable>
      </View>

      <View
        style={{
          flexDirection: "column",
          justifyContent: "flex-start",
          paddingHorizontal: Spacing.LEVEL_2
        }}
      >
        {Object.keys(SORT).map((item) => {
          const sortOptionVisibility = {
            dateCreated: groupType !== "trash",
            relevance: groupType === "search",
            dueDate: groupType === "reminders",
            dateModified: groupType === "reminders" || groupType === "tags",
            dateEdited:
              groupType !== "tags" &&
              groupType !== "reminders" &&
              groupType !== "trash",
            dateDeleted: groupType === "trash"
          };

          // Check if this sort option should be skipped for the current screen
          const shouldSkip =
            item in sortOptionVisibility &&
            !sortOptionVisibility[item as keyof typeof sortOptionVisibility];

          if (shouldSkip) {
            return null;
          }

          return (
            <SortRow
              key={item}
              label={strings.sortByStrings[
                item as keyof typeof strings.sortByStrings
              ]()}
              selected={groupOptions?.sortBy === item}
              onPress={async () => {
                const _groupOptions: GroupOptions = {
                  ...groupOptions,
                  sortBy: item as SortOptions["sortBy"]
                };
                await updateGroupOptions(_groupOptions);
              }}
            />
          );
        })}
      </View>

      {!hideGroupOptions ? (
        <>
          <SectionLabel>{strings.groupBy()}</SectionLabel>

          <View
            style={{
              paddingHorizontal: Spacing.LEVEL_2
            }}
          >
            {Object.keys(GROUP).map((item) => (
              <SortRow
                key={item}
                label={strings.groupByStrings[
                  item as keyof typeof strings.groupByStrings
                ]()}
                selected={
                  groupOptions?.groupBy === GROUP[item as keyof typeof GROUP]
                }
                onPress={async () => {
                  const _groupOptions: GroupOptions = {
                    ...groupOptions,
                    groupBy: item as GroupOptions["groupBy"]
                  };
                  await updateGroupOptions(_groupOptions);
                }}
              />
            ))}
          </View>
        </>
      ) : null}

      {!hideJumpToSection && groups ? (
        <>
          <SectionLabel>{strings.jumpToGroup()}</SectionLabel>

          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              paddingHorizontal: Spacing.LEVEL_3,
              gap: Spacing.LEVEL_2
            }}
          >
            {groups?.map((item, index) => {
              return (
                <Pressable
                  key={item.group.id}
                  onPress={() => onPress(item)}
                  type={
                    currentIndex === index ? "selected" : "secondary-outline"
                  }
                  style={{
                    minWidth: "20%",
                    width: null,
                    borderRadius: 100,
                    paddingHorizontal: Spacing.LEVEL_3,
                    paddingVertical: Spacing.LEVEL_1
                  }}
                >
                  <Paragraph
                    size={AppFontSize.sm}
                    fontFamily={currentIndex === index ? "MEDIUM" : "REGULAR"}
                    color={
                      currentIndex === index
                        ? colors.primary.heading
                        : colors.secondary.paragraph
                    }
                    style={{
                      textAlign: "center"
                    }}
                  >
                    {item.group.title}
                  </Paragraph>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
};

export default Sort;
