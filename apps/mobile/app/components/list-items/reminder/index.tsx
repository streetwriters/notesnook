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
  formatDate,
  getFormattedDate,
  getFormattedReminderTime
} from "@notesnook/common";
import {
  getReminderGroup,
  getUpcomingReminderTime,
  Reminder
} from "@notesnook/core";
import dayjs from "dayjs";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React from "react";
import { View, ViewStyle } from "react-native";
import { notesnook } from "../../../../e2e/test.ids";
import { db } from "../../../common/database";
import { Radius, Spacing } from "../../../common/design/spacing";
import { AppFontSize } from "../../../utils/size";
import useIsSelected from "../../../hooks/use-selected";
import AddReminder from "../../../screens/add-reminder";
import { eSendEvent } from "../../../services/event-manager";
import { selectItem } from "../../../stores/use-selection-store";
import { eCloseSheet } from "../../../utils/events";
import {
  toggleReminderCompleted,
  toggleReminderDisabled
} from "../../../utils/reminders";
import { Properties } from "../../properties";
import AppIcon from "../../ui/AppIcon";
import { IconButton } from "../../ui/icon-button";
import { Pressable } from "../../ui/pressable";
import Heading from "../../ui/typography/heading";
import Paragraph from "../../ui/typography/paragraph";
import SelectionWrapper, { startSelection } from "../selection-wrapper";

const ReminderItem = React.memo(
  ({
    item,
    index,
    isSheet
  }: {
    item: Reminder;
    index: number;
    isSheet: boolean;
  }) => {
    const { colors } = useThemeColors();
    const openReminder = () => {
      if (selectItem(item)) return;
      if (item.completedAt) {
        Properties.present(item, isSheet);
        return;
      }
      AddReminder.present(item, undefined);
      if (isSheet) {
        eSendEvent(eCloseSheet);
      }
    };
    const [selected] = useIsSelected(item);

    const isInactive = item.disabled || !!item.completedAt;
    const isPast = getReminderGroup(item) === "Past";
    const recurringMode =
      item.mode === "repeat" && item.recurringMode
        ? strings.reminderRecurringMode[item.recurringMode]()
        : undefined;
    const chipStyle: ViewStyle = {
      flexDirection: "row",
      alignItems: "center",
      gap: Spacing.LEVEL_0,
      paddingHorizontal: Spacing.LEVEL_0_6,
      paddingVertical: Spacing.LEVEL_0,
      borderRadius: Radius.XS,
      backgroundColor: colors.secondary.background
    };
    const priorityIcon = {
      silent: "bell-simple-slash",
      vibrate: "vibrate",
      urgent: "bell"
    }[item.priority];
    const dateFormat = `ddd, ${db.settings.getDateFormat()}`;
    const upcomingTime =
      item.mode === "repeat" ? getUpcomingReminderTime(item) : item.date;
    const snoozed = !!item.snoozeUntil && item.snoozeUntil > Date.now();
    const triggerTime =
      snoozed && item.snoozeUntil ? item.snoozeUntil : upcomingTime;
    const daysAway = dayjs(triggerTime)
      .startOf("day")
      .diff(dayjs().startOf("day"), "day");
    const showPriority =
      priorityIcon &&
      (!!recurringMode || snoozed || item.priority !== "urgent");
    const subtitleSegments: { text: string; strikethrough?: boolean }[] =
      item.completedAt
        ? [
            {
              text: `${strings.completed()}: ${getFormattedDate(
                item.completedAt,
                "time"
              )}`
            },
            {
              text: formatDate(item.date, { dateFormat, type: "date" }),
              strikethrough: true
            }
          ]
        : item.mode === "permanent"
          ? [{ text: getFormattedReminderTime(item, false) }]
          : [
              {
                text: snoozed
                  ? getFormattedReminderTime(item, false)
                  : `${
                      upcomingTime <= Date.now()
                        ? strings.last()
                        : strings.upcoming()
                    }: ${getFormattedDate(upcomingTime, "time")}`
              },
              {
                text:
                  daysAway === 0
                    ? strings.today()
                    : daysAway === 1
                      ? strings.tomorrow()
                      : formatDate(triggerTime, { dateFormat, type: "date" }),
                strikethrough: item.disabled
              }
            ];

    return (
      <SelectionWrapper
        onPress={openReminder}
        item={item}
        isSheet={isSheet}
        hideSeparator
        style={{
          borderWidth: 1,
          borderColor: selected ? colors.primary.accent : colors.primary.border,
          borderRadius: Radius.XS,
          marginBottom: Spacing.LEVEL_2,
          paddingHorizontal: Spacing.LEVEL_2,
          backgroundColor: selected ? colors.primary.shade : undefined,
          opacity: item.completedAt ? 0.7 : item.disabled ? 0.4 : 1
        }}
        wrapperStyle={{
          paddingHorizontal: Spacing.LEVEL_3
        }}
      >
        <Pressable
          type="transparent"
          hitSlop={{
            top: Spacing.LEVEL_1_10,
            bottom: Spacing.LEVEL_1_10,
            left: Spacing.LEVEL_1_10,
            right: Spacing.LEVEL_1_10
          }}
          onPress={() => {
            if (selectItem(item)) return;
            if (item.disabled && !item.completedAt) {
              toggleReminderDisabled(item);
            } else if (item.mode === "permanent") {
              openReminder();
            } else {
              toggleReminderCompleted(item);
            }
          }}
          onLongPress={() => startSelection(item, isSheet)}
          style={{
            width: "auto",
            alignSelf: "flex-start",
            marginRight: Spacing.LEVEL_1_10
          }}
        >
          <AppIcon
            name={item.completedAt || item.disabled ? "checkbox" : "box-empty"}
            iconFamily="notesnook"
            color={
              item.completedAt || item.disabled
                ? [colors.primary.accent, colors.primary.accentForeground]
                : colors.disabled.icon
            }
            size={AppFontSize.md}
          />
        </Pressable>

        <View
          style={{
            flexGrow: 1,
            flexShrink: 1,
            gap: Spacing.LEVEL_1
          }}
        >
          <View style={{ gap: Spacing.LEVEL_0_6 }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between"
              }}
            >
              <Heading
                fontSize="SM"
                lineHeight="100%"
                style={{
                  flexShrink: 1,
                  textDecorationLine: isInactive ? "line-through" : "none"
                }}
                color={colors.primary.heading}
              >
                {item.title}
              </Heading>

              <IconButton
                testID={notesnook.listitem.menu}
                color={colors.primary.icon}
                name="dots-three"
                iconFamily="notesnook"
                size={AppFontSize.md}
                onPress={() => Properties.present(item, isSheet)}
                style={{
                  justifyContent: "center",
                  height: undefined,
                  width: undefined,
                  borderRadius: 100,
                  alignItems: "center",
                  transform: [{ rotate: "90deg" }]
                }}
              />
            </View>

            {item.description ? (
              <Paragraph fontSize="SM" lineHeight="100%">
                {item.description}
              </Paragraph>
            ) : null}
          </View>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              flexWrap: "wrap",
              gap: Spacing.LEVEL_0_6
            }}
          >
            {subtitleSegments.map((segment, i) => (
              <React.Fragment key={segment.text}>
                {i > 0 ? (
                  <View
                    style={{
                      width: Spacing.LEVEL_0,
                      height: Spacing.LEVEL_0,
                      borderRadius: 100,
                      backgroundColor: colors.secondary.paragraph
                    }}
                  />
                ) : null}
                <Paragraph
                  fontSize="XS"
                  lineHeight="100%"
                  style={{
                    textDecorationLine: segment.strikethrough
                      ? "line-through"
                      : "none"
                  }}
                  color={
                    isPast && i === 0
                      ? colors.error.paragraph
                      : colors.secondary.paragraph
                  }
                >
                  {segment.text}
                </Paragraph>
              </React.Fragment>
            ))}
          </View>

          {recurringMode || showPriority ? (
            <View style={{ flexDirection: "row", gap: Spacing.LEVEL_0_6 }}>
              {recurringMode ? (
                <View style={chipStyle}>
                  <AppIcon
                    name="arrows-clockwise"
                    iconFamily="notesnook"
                    size={AppFontSize.xs}
                    color={colors.primary.icon}
                  />
                  <Paragraph
                    fontSize="XS"
                    lineHeight="100%"
                    color={colors.primary.paragraph}
                  >
                    {recurringMode}
                  </Paragraph>
                </View>
              ) : null}
              {showPriority ? (
                <View style={chipStyle}>
                  <AppIcon
                    name={priorityIcon}
                    iconFamily="notesnook"
                    size={AppFontSize.xs}
                    color={colors.primary.icon}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </SelectionWrapper>
    );
  },
  (prev, next) => {
    if (prev.item?.dateModified !== next.item?.dateModified) {
      return false;
    }
    return true;
  }
);
ReminderItem.displayName = "ReminderItem";

export default ReminderItem;
