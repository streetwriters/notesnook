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
import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useTotalNotes } from "../../hooks/use-db-item";

import { db } from "../../common/database";
import { Radius, Spacing } from "../../common/design/spacing";
import {
  eSubscribeEvent,
  subscribeToItemUpdate
} from "../../services/event-manager";
import Navigation from "../../services/navigation";
import useNavigationStore, {
  RouteParams
} from "../../stores/use-navigation-store";
import { useRelationStore } from "../../stores/use-relation-store";
import { eAfterSync, eMenuItemUpdate } from "../../utils/events";
import { SideMenuItem } from "../../utils/menu-items";
import { AppFontSize } from "../../utils/size";
import { Pressable } from "../ui/pressable";
import Paragraph from "../ui/typography/paragraph";
import { useSideBarDraggingStore } from "./dragging-store";
import AppIcon from "../ui/AppIcon";

export function MenuItem({
  item,
  index,
  testID,
  renderIcon
}: {
  item: SideMenuItem;
  index?: number;
  testID?: string;
  renderIcon?: (item: SideMenuItem, size: number) => React.ReactNode;
}) {
  const [itemCount, setItemCount] = useState(0);
  const { colors } = useThemeColors();
  const isRouteFocused = useNavigationStore(
    (state) => state.focusedRouteId === item.id
  );
  const dragging = useSideBarDraggingStore((state) => state.dragging);
  const isFocused = isRouteFocused && !dragging;
  const totalNotes = useTotalNotes(
    item.dataType as "notebook" | "tag" | "color"
  );
  const update = useRelationStore((state) => state.updater);
  const getTotalNotesRef = useRef(totalNotes.getTotalNotes);
  getTotalNotesRef.current = totalNotes.getTotalNotes;
  const menuItemCount = !item.data
    ? itemCount
    : totalNotes.totalNotes(item.data.id);

  useEffect(() => {
    if (item.data) {
      getTotalNotesRef.current([item.data?.id]);
    }
  }, [item.data, update]);

  useEffect(() => {
    const onSyncComplete = async () => {
      try {
        if (!item.data) {
          switch (item.id) {
            case "Notes":
              setItemCount(await db.notes.all.count());
              break;
            case "Favorites":
              setItemCount(await db.notes.favorites.count());
              break;
            case "Reminders":
              setItemCount(await db.reminders.all.count());
              break;
            case "Monographs":
              setItemCount(await db.monographs.all.count());
              break;
            case "Archive":
              setItemCount(await db.notes.archived.count());
              break;
            case "Trash":
              {
                setItemCount((await db.trash.all()).length);
              }
              break;
          }
        } else {
          getTotalNotesRef.current?.([item.data.id]);
        }
      } catch (e) {
        /** Empty */
      }
    };
    const events = [eSubscribeEvent(eAfterSync, onSyncComplete)];

    if (!item.data) {
      events.push(eSubscribeEvent(eMenuItemUpdate, onSyncComplete));
    }

    if (item.data?.id) {
      events.push(
        subscribeToItemUpdate(item?.data?.id, item?.data?.type, onSyncComplete)
      );
    }
    onSyncComplete();
    return () => {
      events?.forEach((e) => e?.unsubscribe());
    };
  }, [item.data, item.id]);

  const _onPress = () => {
    if (useSideBarDraggingStore.getState().dragging) return;
    if (item.onPress) return item.onPress(item);
    Navigation.closeDrawer();
    if (useNavigationStore.getState().currentRoute !== item.id) {
      Navigation.navigate(item.id as keyof RouteParams, {
        canGoBack: false
      });
    }
  };

  return (
    <Pressable
      testID={testID}
      key={item.id}
      onPress={_onPress}
      onLongPress={() => item.onLongPress?.(item)}
      type={isFocused ? "selected" : "plain"}
      style={{
        width: "100%",
        alignSelf: "center",
        borderRadius: Radius.XS,
        borderWidth: 0,
        flexDirection: "row",
        paddingHorizontal: Spacing.LEVEL_1,
        justifyContent: "space-between",
        alignItems: "center",
        paddingVertical: Spacing.LEVEL_1,
        marginBottom: Spacing.LEVEL_0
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
        {renderIcon ? (
          renderIcon(item, AppFontSize.md)
        ) : (
          <AppIcon
            style={{
              textAlignVertical: "center",
              textAlign: "left"
            }}
            iconFamily="notesnook"
            allowFontScaling
            name={item.icon}
            color={
              item.icon === "crown"
                ? colors.static.yellow
                : isFocused
                  ? colors.selected.icon
                  : colors.secondary.icon
            }
            size={AppFontSize.md}
          />
        )}

        <Paragraph
          color={
            isFocused ? colors.selected.paragraph : colors.primary.paragraph
          }
          style={{ flexShrink: 1 }}
          fontSize="SM"
        >
          {item.title}
        </Paragraph>
      </View>

      <View
        style={{
          minHeight: Spacing.LEVEL_4,
          marginLeft: Spacing.LEVEL_1,
          justifyContent: "center"
        }}
      >
        <Paragraph
          fontSize="XS"
          color={
            isFocused ? colors.selected.paragraph : colors.primary.paragraph
          }
        >
          {menuItemCount}
        </Paragraph>
      </View>
    </Pressable>
  );
}
