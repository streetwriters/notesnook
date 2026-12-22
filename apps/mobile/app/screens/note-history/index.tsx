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

import { LegendList } from "@legendapp/list";
import { getFormattedDate } from "@notesnook/common";
import { HistorySession, Note, VirtualizedGrouping } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FontSizes } from "../../common/design/font";
import { Radius, Spacing } from "../../common/design/spacing";
import { db } from "../../common/database";
import { Header } from "../../components/header";
import AppIcon from "../../components/ui/AppIcon";
import CirclesBackground from "../../components/ui/circles-background";
import { presentDialog } from "../../components/dialog/functions";
import { Pressable } from "../../components/ui/pressable";
import Heading from "../../components/ui/typography/heading";
import Paragraph from "../../components/ui/typography/paragraph";
import { useDBItem } from "../../hooks/use-db-item";
import { ToastManager } from "../../services/event-manager";
import Navigation, { NavigationProps } from "../../services/navigation";
import { openLinkInBrowser } from "../../utils/functions";

export const getSessionTime = (start: number, end: number) => {
  const endTime = end + 60000;
  const startDate = getFormattedDate(start, "date");
  const endDate = getFormattedDate(endTime, "date");
  const minutes = Math.max(1, Math.round((endTime - start) / 60000));

  return `${getFormattedDate(start, "time")} – ${
    endDate === startDate ? "" : endDate + " "
  }${getFormattedDate(endTime, "time")} · ${minutes} min session`; // TODO(strings)
};

const getDate = (start: number, end: number) => {
  const _start_date = getFormattedDate(start, "date");
  const _end_date = getFormattedDate(end + 60000, "date");

  const _start_time = getFormattedDate(start, "time");
  const _end_time = getFormattedDate(end + 60000, "time");

  return `${_start_date} ${_start_time} - ${
    _end_date === _start_date ? " " : _end_date + " "
  }${_end_time}`;
};

const HistoryItem = ({
  index,
  items,
  note
}: {
  index: number;
  items?: VirtualizedGrouping<HistorySession>;
  note: Note;
}) => {
  const [item] = useDBItem(index, "noteHistory", items);
  const { colors } = useThemeColors();

  const preview = useCallback(
    (item: HistorySession) => {
      Navigation.navigate("NotePreview", {
        note,
        session: {
          ...item,
          session: getDate(item.dateCreated, item.dateModified)
        }
      });
    },
    [note]
  );

  return (
    <Pressable
      type={"transparent"}
      onPress={() => {
        if (!item) return;
        preview(item);
      }}
      customSelectedColor={colors.primary.shade}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: Spacing.LEVEL_1,
        padding: Spacing.LEVEL_2,
        borderRadius: Radius.XS,
        borderWidth: 1,
        borderColor: colors.secondary.border,
        marginBottom: Spacing.LEVEL_1
      }}
    >
      {!item ? null : (
        <>
          <View
            style={{
              padding: Spacing.LEVEL_1,
              borderRadius: Radius.XS_2,
              backgroundColor: colors.secondary.background
            }}
          >
            <AppIcon
              name="clock"
              iconFamily="notesnook"
              size={FontSizes.MD}
              color={colors.primary.icon}
            />
          </View>
          <View style={{ flex: 1, gap: Spacing.LEVEL_1 }}>
            <Paragraph
              fontSize="MD"
              lineHeight="120%"
              fontFamily="SEMI_BOLD"
              color={colors.primary.heading}
            >
              {getFormattedDate(item.dateCreated, "date")}
            </Paragraph>
            <Paragraph
              fontSize="SM"
              lineHeight="120%"
              color={colors.primary.paragraph}
            >
              {getSessionTime(item.dateCreated, item.dateModified)}
            </Paragraph>
          </View>
          <AppIcon
            name="chevron-right"
            iconFamily="notesnook"
            size={FontSizes.MD}
            color={colors.secondary.icon}
          />
        </>
      )}
    </Pressable>
  );
};

const NoteHistory = (props: NavigationProps<"NoteHistory">) => {
  const note = props.route.params.note;
  const { colors } = useThemeColors();
  const [history, setHistory] = useState<VirtualizedGrouping<HistorySession>>();
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(() => {
    db.noteHistory
      .get(note.id)
      .sorted({
        sortBy: "dateModified",
        sortDirection: "desc"
      })
      .then((result) => {
        setHistory(result);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [note.id]);

  useEffect(() => {
    refresh();
    return props.navigation.addListener("focus", refresh);
  }, [refresh, props.navigation]);

  const clearHistory = () => {
    presentDialog({
      title: strings.clearHistory(),
      paragraph: strings.clearHistoryConfirmation(),
      positiveText: strings.clear(),
      negativeText: strings.cancel(),
      positiveType: "errorShade",
      positivePress: async () => {
        await db.noteHistory.clearSessions(note.id);
        refresh();
        ToastManager.show({
          heading: strings.historyCleared(),
          type: "success"
        });
      }
    });
  };

  const renderItem = useCallback(
    ({ index }: { index: number }) => (
      <HistoryItem index={index} items={history} note={note} />
    ),
    [history, note]
  );

  const hasHistory = !!history?.placeholders.length;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.primary.background }}
    >
      <Header
        renderedInRoute="NoteHistory"
        id="NoteHistory"
        title={strings.noteHistory()}
        style={{ backgroundColor: colors.primary.background }}
        canGoBack
        rightButtons={
          hasHistory
            ? [
                {
                  name: "trash",
                  iconFamily: "notesnook",
                  size: FontSizes.MD,
                  color: colors.error.icon,
                  onPress: clearHistory
                }
              ]
            : undefined
        }
      />

      <View
        style={{
          flex: 1,
          paddingHorizontal: Spacing.LEVEL_3,
          paddingTop: Spacing.LEVEL_3,
          gap: Spacing.LEVEL_3
        }}
      >
        <View style={{ flex: 1 }}>
          <LegendList
            data={history?.placeholders || []}
            estimatedItemSize={50}
            extraData={history}
            contentContainerStyle={{ flexGrow: 1 }}
            ListEmptyComponent={
              <View
                style={{
                  flex: 1,
                  justifyContent: "center",
                  alignItems: "center",
                  gap: Spacing.LEVEL_4
                }}
              >
                {loading ? (
                  <ActivityIndicator color={colors.primary.accent} />
                ) : (
                  <>
                    <CirclesBackground>
                      <AppIcon
                        name="clock"
                        iconFamily="notesnook"
                        size={FontSizes.XL}
                        color={colors.primary.accentForeground}
                      />
                    </CirclesBackground>
                    <View
                      style={{ gap: Spacing.LEVEL_0_6, alignItems: "center" }}
                    >
                      <Heading fontSize="XL" style={{ textAlign: "center" }}>
                        {/* TODO(strings) */}
                        No note history
                      </Heading>
                      <Paragraph fontSize="SM" style={{ textAlign: "center" }}>
                        {strings.noteHistoryPlaceholder()}
                      </Paragraph>
                    </View>
                  </>
                )}
              </View>
            }
            renderItem={renderItem}
          />
        </View>

        <Paragraph
          fontSize="XS"
          color={colors.secondary.paragraph}
          style={{ alignSelf: "center", paddingBottom: Spacing.LEVEL_2 }}
        >
          {strings.noteHistoryNotice[0]()}{" "}
          <Text
            onPress={() => {
              openLinkInBrowser(
                "https://notesnook.com/help/note-version-history"
              );
            }}
            style={{
              color: colors.primary.accent,
              textDecorationLine: "underline"
            }}
          >
            {strings.noteHistoryNotice[1]()}
          </Text>
        </Paragraph>
      </View>
    </SafeAreaView>
  );
};

export default NoteHistory;
