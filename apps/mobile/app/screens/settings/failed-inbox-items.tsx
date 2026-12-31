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
import { getFormattedDate, usePromise } from "@notesnook/common";
import { InboxItemsHistoryErrorContext } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import Clipboard from "@react-native-clipboard/clipboard";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { Radius, Spacing } from "../../common/design/spacing";
import { db } from "../../common/database";
import { presentDialog } from "../../components/dialog/functions";
import { Header } from "../../components/header";
import AppIcon from "../../components/ui/AppIcon";
import { ErrorState } from "../../components/ui/state-view";
import { IconButton } from "../../components/ui/icon-button";
import { Pressable } from "../../components/ui/pressable";
import Heading from "../../components/ui/typography/heading";
import Paragraph from "../../components/ui/typography/paragraph";
import { ToastManager } from "../../services/event-manager";
import LineSeparator from "../../components/ui/seperator/line-separator";

type FailedInboxItem = {
  id: string;
  dateSynced: number;
  errorContext?: string;
};

function parseErrorContext(
  raw: string | undefined
): InboxItemsHistoryErrorContext | null {
  if (!raw) return null;

  try {
    return JSON.parse(raw) as InboxItemsHistoryErrorContext;
  } catch {
    return null;
  }
}

function PayloadDataBlock({
  value,
  defaultExpanded
}: {
  value: string;
  defaultExpanded: boolean;
}) {
  const { colors } = useThemeColors();
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(defaultExpanded);

  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 1000);
    return () => clearTimeout(timeout);
  }, [copied]);

  return (
    <View
      style={{
        backgroundColor: colors.secondary.background,
        borderRadius: Radius.S,
        padding: Spacing.LEVEL_2,
        gap: Spacing.LEVEL_2,
        width: "100%"
      }}
    >
      <Pressable
        type="transparent"
        onPress={() => setExpanded((prev) => !prev)}
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          borderRadius: 0,
          backgroundColor: "transparent",
          borderWidth: 0
        }}
      >
        <Heading fontSize="MD" lineHeight="100%">
          {strings.payloadData()}
        </Heading>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: Spacing.LEVEL_1
          }}
        >
          <IconButton
            name={copied ? "check" : "copy-simple"}
            iconFamily="notesnook"
            size={16}
            color={colors.primary.accent}
            onPress={() => {
              try {
                Clipboard.setString(value);
                setCopied(true);
                ToastManager.show({
                  message: strings.copied(),
                  type: "success"
                });
              } catch {
                ToastManager.show({
                  message: strings.failedToCopyToClipboard(),
                  type: "error"
                });
              }
            }}
          />
          <AppIcon
            name={expanded ? "caret-up" : "caret-down"}
            iconFamily="notesnook"
            size={16}
            color={colors.primary.icon}
          />
        </View>
      </Pressable>

      {expanded ? (
        <>
          <LineSeparator />
          <View
            style={{
              backgroundColor: colors.tertiary.background,
              borderRadius: Radius.S,
              padding: Spacing.LEVEL_2
            }}
          >
            <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled>
              <Paragraph fontSize="SM" lineHeight="120%">
                {value}
              </Paragraph>
            </ScrollView>
          </View>
        </>
      ) : null}
    </View>
  );
}

export const FailedInboxItems = () => {
  const { colors } = useThemeColors();
  const result = usePromise(() => db.inboxItemsHistory.failed.items());

  async function deleteItem(id: string) {
    await db.inboxItemsHistory.delete([id]);
    ToastManager.show({
      message: strings.itemDeleted(),
      type: "success"
    });

    if (result.status !== "pending") {
      result.refresh();
    }
  }

  const items = (
    result.status === "fulfilled" ? result.value : []
  ) as FailedInboxItem[];

  return (
    <View
      style={{
        flex: 1
      }}
    >
      <Header
        renderedInRoute="Settings"
        title={strings.failedInboxItems()}
        canGoBack={true}
        id="Settings"
        style={{
          backgroundColor: "transparent"
        }}
        rightButtons={
          items?.length > 0
            ? [
                {
                  name: "trash",
                  iconFamily: "notesnook",
                  size: 16,
                  color: colors.error.icon,
                  onPress: async () => {
                    presentDialog({
                      title: strings.deleteAll(),
                      paragraph: strings.deleteAllFailedItemsDesc(),
                      positiveText: strings.delete(),
                      negativeText: strings.cancel(),
                      positiveType: "destructive",
                      positivePress: async () => {
                        if (result.status !== "pending") {
                          await db.inboxItemsHistory.deleteFailed();
                          result.refresh();
                        }

                        return true;
                      }
                    });
                  }
                }
              ]
            : undefined
        }
      />

      <LineSeparator paddingHorizontal={Spacing.LEVEL_3} />

      {result.status === "pending" ? (
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            gap: Spacing.LEVEL_2
          }}
        >
          <ActivityIndicator size={24} color={colors.primary.icon} />
          <Paragraph color={colors.secondary.paragraph}>
            {strings.loading()}
          </Paragraph>
        </View>
      ) : null}

      {result.status === "rejected" ? (
        <ErrorState
          title={strings.somethingWentWrong()}
          description={result.reason?.message}
          onRetry={result.refresh}
        />
      ) : null}

      {result.status === "fulfilled" && items.length === 0 ? (
        <View
          style={{
            paddingHorizontal: Spacing.LEVEL_3,
            paddingTop: Spacing.LEVEL_2,
            flex: 1,
            justifyContent: "center",
            alignItems: "center"
          }}
        >
          <Paragraph
            color={colors.secondary.paragraph}
            style={{ textAlign: "center" }}
          >
            {strings.noFailedInboxItems()}
          </Paragraph>
        </View>
      ) : null}

      {result.status === "fulfilled" && items.length > 0 ? (
        <ScrollView
          contentContainerStyle={{
            gap: Spacing.LEVEL_4,
            paddingHorizontal: Spacing.LEVEL_3,
            paddingTop: Spacing.LEVEL_4,
            paddingBottom: Spacing.LEVEL_4
          }}
        >
          {items.map((item) => {
            const context = parseErrorContext(item.errorContext);
            const { message, description, ...rest } =
              context ??
              ({} as Partial<InboxItemsHistoryErrorContext> &
                Record<string, unknown>);
            const details =
              Object.keys(rest).length > 0
                ? JSON.stringify(rest, null, 2)
                : undefined;

            return (
              <View
                key={item.id}
                style={{
                  gap: Spacing.LEVEL_2,
                  width: "100%"
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "flex-start",
                    gap: Spacing.LEVEL_2
                  }}
                >
                  <View style={{ gap: Spacing.LEVEL_2, flex: 1 }}>
                    <View style={{ gap: Spacing.LEVEL_0_6 }}>
                      <Heading fontSize="LG">
                        {(message as string) || strings.failed()}
                      </Heading>
                      {description ? (
                        <Paragraph fontSize="SM" lineHeight="120%">
                          {description as string}
                        </Paragraph>
                      ) : null}
                    </View>

                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: Spacing.LEVEL_0_6
                      }}
                    >
                      <Paragraph
                        fontSize="XS"
                        color={colors.secondary.paragraph}
                      >
                        {getFormattedDate(item.dateSynced, "date")}
                      </Paragraph>
                      <View
                        style={{
                          width: 4,
                          height: 4,
                          borderRadius: Radius.MD,
                          backgroundColor: colors.secondary.paragraph
                        }}
                      />
                      <Paragraph
                        fontSize="XS"
                        color={colors.secondary.paragraph}
                      >
                        {getFormattedDate(item.dateSynced, "time")}
                      </Paragraph>
                    </View>
                  </View>

                  <IconButton
                    type="secondary-simple"
                    name="trash"
                    iconFamily="notesnook"
                    size={16}
                    padding={Spacing.LEVEL_1}
                    color={colors.error.icon}
                    style={{ borderRadius: Radius.XS, alignSelf: "flex-start" }}
                    onPress={() => {
                      presentDialog({
                        title: strings.delete(),
                        paragraph: strings.areYouSure(),
                        positiveText: strings.delete(),
                        positiveType: "destructive",
                        negativeText: strings.cancel(),
                        positivePress: async () => {
                          try {
                            await deleteItem(item.id);
                            return true;
                          } catch (error) {
                            ToastManager.error(error as Error);
                            return false;
                          }
                        }
                      });
                    }}
                  />
                </View>

                {details ? (
                  <PayloadDataBlock
                    value={details}
                    defaultExpanded={items.length === 1}
                  />
                ) : null}
              </View>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
};
