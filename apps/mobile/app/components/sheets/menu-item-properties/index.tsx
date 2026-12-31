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

import { useAreFeaturesAvailable } from "@notesnook/common";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { useEffect } from "react";
import { View } from "react-native";
import {
  eSendEvent,
  presentSheet,
  ToastManager
} from "../../../services/event-manager";
import SettingsService from "../../../services/settings";
import {
  eAfterSync,
  eCloseSheet,
  eMenuItemUpdate
} from "../../../utils/events";
import { Radius, Spacing } from "../../../common/design/spacing";
import { SideMenuItem } from "../../../utils/menu-items";
import { AppFontSize } from "../../../utils/size";
import { useSideBarDraggingStore } from "../../side-menu/dragging-store";
import AppIcon from "../../ui/AppIcon";
import { Pressable } from "../../ui/pressable";
import Paragraph from "../../ui/typography/paragraph";
import PaywallSheet from "../paywall";
import { presentDialog } from "../../dialog/functions";
import { db } from "../../../common/database";
import { useTrashStore } from "../../../stores/use-trash-store";
import { useSettingStore } from "../../../stores/use-setting-store";
export const MenuItemProperties = ({ item }: { item: SideMenuItem }) => {
  const { colors } = useThemeColors();
  const featuresAvailable = useAreFeaturesAvailable([
    "customHomepage",
    "customizableSidebar"
  ]);
  const isAppLoading = useSettingStore((state) => state.isAppLoading);
  const trash = useTrashStore((state) => state.items);

  useEffect(() => {
    if (!isAppLoading) {
      useTrashStore.getState().refresh();
    }
  }, [isAppLoading]);

  return !featuresAvailable ? null : (
    <View
      style={{
        width: "100%",
        paddingHorizontal: Spacing.LEVEL_2,
        justifyContent: "center",
        alignItems: "center"
      }}
    >
      {[
        {
          title: strings.setAsHomepageTitle(),
          onPress: async () => {
            if (!featuresAvailable?.customHomepage.isAllowed) {
              ToastManager.show({
                message: featuresAvailable?.customHomepage.error,
                type: "info",
                context: "local",
                actionText: strings.upgrade(),
                func: () => {
                  PaywallSheet.present(featuresAvailable?.customHomepage);
                }
              });
              return;
            }
            SettingsService.setProperty("homepageV2", {
              id: item.id,
              type: "default"
            });
            eSendEvent(eCloseSheet);
          },
          icon: "home",
          iconFamily: "notesnook" as const,
          type: "switch",
          state: SettingsService.getProperty("homepageV2")?.id === item.id,
          locked: !featuresAvailable?.customHomepage.isAllowed
        },
        {
          title: strings.reorder(),
          onPress: async () => {
            if (!featuresAvailable?.customizableSidebar.isAllowed) {
              ToastManager.show({
                message: featuresAvailable?.customizableSidebar.error,
                type: "info",
                context: "local",
                actionText: strings.upgrade(),
                func: () => {
                  PaywallSheet.present(featuresAvailable?.customizableSidebar);
                }
              });
              return;
            }
            useSideBarDraggingStore.setState({
              dragging: true
            });
            eSendEvent(eCloseSheet);
          },
          iconFamily: "notesnook" as const,
          icon: "sort-ascending",
          locked: !featuresAvailable?.customizableSidebar.isAllowed
        },
        ...(item.id === "Trash"
          ? [
              {
                title: strings.clearTrash(),
                onPress: async () => {
                  if (!trash || trash?.length === 0) return;
                  eSendEvent(eCloseSheet);
                  setTimeout(() => {
                    presentDialog({
                      title: strings.clearTrashConfirm(),
                      paragraph: strings.clearTrashDesc(),
                      positiveText: strings.clear(),
                      positiveType: "error",
                      positivePress: async () => {
                        await db.trash.clear();
                        useTrashStore.getState().clear();
                        eSendEvent(eMenuItemUpdate);
                        eSendEvent(eAfterSync);
                        ToastManager.show({
                          message: strings.trashCleared(),
                          type: "success"
                        });
                        return true;
                      }
                    });
                  }, 500);
                },
                icon: "trash",
                iconFamily: "notesnook" as const,
                disabled: !trash || trash?.length === 0
              }
            ]
          : [])
      ].map((item) => (
        <Pressable
          key={item.title}
          style={{
            padding: Spacing.LEVEL_1,
            alignItems: "center",
            flexDirection: "row",
            justifyContent: "flex-start",
            gap: Spacing.LEVEL_1,
            borderRadius: Radius.XS,
            opacity: item.disabled ? 0.4 : item.locked ? 0.6 : 1
          }}
          onPress={() => {
            item.onPress();
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: Spacing.LEVEL_1
            }}
          >
            <View
              style={{
                width: Spacing.LEVEL_7,
                height: Spacing.LEVEL_7,
                borderRadius: Radius.XS,
                backgroundColor: colors.secondary.background,
                alignItems: "center",
                justifyContent: "center"
              }}
            >
              <AppIcon
                color={colors.secondary.icon}
                name={item.icon}
                iconFamily={"iconFamily" in item ? item.iconFamily : undefined}
                size={16}
              />
            </View>
            <Paragraph fontSize="SM" color={colors.primary.heading}>
              {item.title}
            </Paragraph>
          </View>
          {item.locked ? (
            <AppIcon
              name="crown-simple"
              iconFamily="notesnook"
              size={14}
              color={colors.static.orange}
              style={{ marginLeft: "auto" }}
            />
          ) : item.type === "switch" && item.state ? (
            <AppIcon
              name="check"
              size={16}
              color={colors.primary.accent}
              style={{ marginLeft: "auto" }}
            />
          ) : null}
        </Pressable>
      ))}
    </View>
  );
};

MenuItemProperties.present = (item: SideMenuItem) => {
  presentSheet({
    component: <MenuItemProperties item={item} />
  });
};
