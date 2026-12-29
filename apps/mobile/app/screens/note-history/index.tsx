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
import { HistorySession, Note, VirtualizedGrouping } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FontSizes } from "../../common/design/font";
import { Radius, Spacing } from "../../common/design/spacing";
import { db } from "../../common/database";
import { Header } from "../../components/header";
import AppIcon from "../../components/ui/AppIcon";
import { Empty } from "../../components/list/empty";
import { presentDialog } from "../../components/dialog/functions";
import { Pressable } from "../../components/ui/pressable";
import Paragraph from "../../components/ui/typography/paragraph";
import { SessionInfo } from "../../components/history/session-info";
import { useDBItem } from "../../hooks/use-db-item";
import { ToastManager } from "../../services/event-manager";
import Navigation, { NavigationProps } from "../../services/navigation";
import { openLinkInBrowser } from "../../utils/functions";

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
        session: item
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
        borderColor: colors.primary.separator,
        marginBottom: Spacing.LEVEL_1
      }}
    >
      {!item ? null : (
        <>
          <SessionInfo
            session={item}
            iconBackground={colors.secondary.background}
          />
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
      title: strings.deleteAllHistory(),
      paragraph: strings.deleteAllHistoryDesc(),
      positiveText: strings.clear(),
      negativeText: strings.cancel(),
      positiveType: "destructive",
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
              <Empty
                loading={loading}
                dataType="note-history"
                placeholder={{
                  title: strings.noNoteHistory(),
                  paragraph: strings.noteHistoryPlaceholder(),
                  illustration: "clock",
                  loading: ""
                }}
              />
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
