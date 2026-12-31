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

import { Spacing } from "../../common/design/spacing";
import { Item, ItemType, VirtualizedGrouping } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { useEffect, useRef, useState } from "react";
import {
  BackHandler,
  NativeEventSubscription,
  Platform,
  View
} from "react-native";
import { Menu } from "react-native-material-menu";
import { db } from "../../common/database";
import { ToastManager } from "../../services/event-manager";
import Navigation from "../../services/navigation";
import useNavigationStore from "../../stores/use-navigation-store";
import { useSelectionStore } from "../../stores/use-selection-store";
import { useTrashStore } from "../../stores/use-trash-store";
import { deleteItems } from "../../utils/functions";
import { PinnedNotesWidget } from "../../services/pinned-notes-widget";
import { fluidTabsRef } from "../../utils/global-refs";
import { updateNotebook } from "../../utils/notebooks";
import { toggleReminderCompleted } from "../../utils/reminders";
import { sleep } from "../../utils/time";
import { presentDialog } from "../dialog/functions";
import ExportNotesSheet from "../sheets/export-notes";
import { IconProps } from "../ui/AppIcon";
import { TabBarButton } from "../side-menu/tab-bar-button";
import ManageTags from "../../screens/manage-tags";

export const SelectionHeader = React.memo(
  ({
    items,
    type,
    id,
    renderedInRoute
  }: {
    items?: VirtualizedGrouping<Item>;
    id?: string;
    type?: ItemType;
    renderedInRoute?: string;
  }) => {
    const menuRef = useRef<Menu>(null);
    const { colors } = useThemeColors();
    const { colors: navigationColors } = useThemeColors("navigationMenu");
    const selectionMode = useSelectionStore((state) => state.selectionMode);
    const selectedItemsList = useSelectionStore(
      (state) => state.selectedItemsList
    );
    const clearSelection = useSelectionStore((state) => state.clearSelection);
    const allSelected =
      items?.placeholders?.length === selectedItemsList.length;
    const focusedRouteId = useNavigationStore((state) => state.focusedRouteId);
    const completing = useRef(false);
    // True when every selected (non-permanent) reminder is already completed,
    // in which case the Complete button toggles them back to incomplete.
    const [allCompleted, setAllCompleted] = useState(false);
    useEffect(() => {
      if (type !== "reminder" || !selectedItemsList.length) {
        setAllCompleted(false);
        return;
      }
      let cancelled = false;
      db.reminders.all.items(selectedItemsList).then((reminders) => {
        if (cancelled) return;
        const toggleable = reminders.filter((r) => r.mode !== "permanent");
        setAllCompleted(
          toggleable.length > 0 && toggleable.every((r) => !!r.completedAt)
        );
      });
      return () => {
        cancelled = true;
      };
    }, [type, selectedItemsList]);
    useEffect(() => {
      if (selectionMode) {
        fluidTabsRef.current?.lock();
      } else {
        fluidTabsRef.current?.unlock();
      }
    }, [selectionMode]);

    const addToFavorite = async () => {
      if (!selectedItemsList.length) return;
      db.notes.favorite(true, ...selectedItemsList);
      Navigation.queueRoutesForUpdate();
      clearSelection();
    };

    const restoreItem = async () => {
      if (!selectedItemsList.length) return;
      await db.trash.restore(...selectedItemsList);
      Navigation.queueRoutesForUpdate();
      PinnedNotesWidget.updateNotes();

      clearSelection();
      ToastManager.show({
        heading: strings.restored(),
        type: "success"
      });
    };

    const deleteItem = async () => {
      if (!type) return;
      presentDialog({
        title: strings.doActions.permanentlyDelete.unknown(
          type,
          selectedItemsList.length
        ),
        paragraph: strings.actionConfirmations.permanentlyDelete.unknown(
          type,
          selectedItemsList.length
        ),
        positiveText: strings.delete(),
        negativeText: strings.cancel(),
        positivePress: async () => {
          if (!selectedItemsList.length) return;
          await db.trash.delete(...selectedItemsList);
          useTrashStore.getState().refresh();
          clearSelection();
        },
        positiveType: "errorShade"
      });
    };

    useEffect(() => {
      const onBackPress = () => {
        clearSelection();
        return true;
      };
      let sub: NativeEventSubscription | undefined;
      if (selectionMode) {
        sub = BackHandler.addEventListener("hardwareBackPress", onBackPress);
      }

      return () => {
        sub?.remove();
      };
    }, [clearSelection, selectionMode]);

    const tileStyle = { flex: 1, minWidth: 0 };

    const actions: {
      title: string;
      label: string;
      icon: string;
      iconFamily?: IconProps["iconFamily"];
      visible: boolean;
      onPress: () => void;
    }[] = !selectedItemsList.length
      ? []
      : (focusedRouteId === "Monographs"
          ? [
              {
                title: strings.unpublish(),
                label: strings.unpublish(),
                onPress: () => {
                  presentDialog({
                    title: strings.doActions.unpublish.note(
                      selectedItemsList.length
                    ),
                    positiveText: strings.unpublish(),
                    negativeText: strings.cancel(),
                    positivePress: async () => {
                      for (const id of selectedItemsList) {
                        await db.monographs.unpublish(id);
                      }
                      Navigation.queueRoutesForUpdate();
                      clearSelection();
                    },
                    positiveType: "errorShade"
                  });
                },
                visible: true,
                icon: "trash"
              }
            ]
          : [
              {
                title: strings.manageTags(),
                label: strings.tags(),
                onPress: async () => {
                  ManageTags.present(selectedItemsList);
                },
                visible: type === "note",
                icon: "shopping-mode",
                iconFamily: "notesnook"
              },
              {
                title: strings.export(),
                label: strings.export(),
                onPress: async () => {
                  ExportNotesSheet.present(selectedItemsList);
                },
                visible: type === "note",
                icon: "export"
              },
              {
                title: strings.addToNotebook(),
                label: strings.add(),
                onPress: async () => {
                  Navigation.navigate("LinkNotebooks", {
                    noteIds: selectedItemsList
                  });
                },
                visible: type === "note",
                icon: "plus"
              },
              {
                title: strings.unlinkNotebook(),
                label: strings.remove(),
                onPress: async () => {
                  if (!id) return;
                  await db.notes.removeFromNotebook(id, ...selectedItemsList);
                  updateNotebook(id);
                  Navigation.queueRoutesForUpdate();
                  clearSelection();
                },
                visible: renderedInRoute === "Notebook",
                icon: "minus"
              },
              {
                title: strings.unfavorite(),
                label: strings.unfavorite(),
                onPress: addToFavorite,
                visible: focusedRouteId === "Favorites",
                icon: "star-off",
                iconFamily: "material"
              },
              {
                title: strings.moveToTrash(),
                label: strings.delete(),
                onPress: async () => {
                  const selection = useSelectionStore.getState();
                  if (!selection.selectionMode) return;
                  await deleteItems(
                    selection.selectionMode as ItemType,
                    selection.selectedItemsList
                  );
                  selection.clearSelection();
                  selection.setSelectionMode(undefined);
                },
                visible: type === "note" || type === "notebook",
                icon: "trash"
              },
              {
                title: strings.doActions.delete.unknown(
                  type!,
                  selectedItemsList.length
                ),
                label: strings.delete(),
                onPress: async () => {
                  const selection = useSelectionStore.getState();
                  if (!selection.selectionMode) return;
                  await deleteItems(
                    selection.selectionMode as ItemType,
                    selection.selectedItemsList
                  );
                  selection.clearSelection();
                  selection.setSelectionMode(undefined);
                },
                visible:
                  type !== "trash" && type !== "note" && type !== "notebook",
                icon: "trash"
              },
              {
                title: strings.restore(),
                label: strings.restore(),
                onPress: restoreItem,
                visible: type === "trash",
                icon: "delete-restore"
              },
              {
                title: strings.delete(),
                label: strings.delete(),
                onPress: deleteItem,
                visible: type === "trash",
                icon: "trash"
              }
            ]
        ).filter((item) => item.visible);

    return selectionMode !== type || focusedRouteId !== id ? null : (
      <View
        style={{
          width: "100%",
          zIndex: 999,
          position: "absolute",
          bottom: 0,
          backgroundColor: colors.primary.background,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.06,
          shadowRadius: 22.5,
          elevation: 8
        }}
      >
        <View
          style={{
            flexDirection: "row",
            width: "100%",
            justifyContent: "space-between",
            paddingVertical: Spacing.LEVEL_2,
            borderTopWidth: 1,
            borderTopColor: navigationColors.primary.separator,
            backgroundColor: colors.primary.background
          }}
        >
          <TabBarButton
            style={tileStyle}
            fitLabel
            icon="checks"
            label={strings.selectAll()}
            isActive={allSelected}
            onPress={async () => {
              useSelectionStore
                .getState()
                .setAll(allSelected ? [] : [...((await items?.ids()) || [])]);
            }}
          />
          {type === "reminder" ? (
            <TabBarButton
              style={tileStyle}
              fitLabel
              icon="check"
              testID="select-complete"
              label={allCompleted ? "Incomplete" : strings.complete()}
              onPress={async () => {
                if (completing.current) return;
                completing.current = true;
                try {
                  const reminders = await db.reminders.all.items(
                    useSelectionStore.getState().selectedItemsList
                  );
                  const toggleable = reminders.filter(
                    (r) => r.mode !== "permanent"
                  );
                  const undo =
                    toggleable.length > 0 &&
                    toggleable.every((r) => !!r.completedAt);
                  const completable = toggleable.filter((r) =>
                    undo ? !!r.completedAt : !r.completedAt
                  );
                  if (!completable.length) return;
                  for (const reminder of completable) {
                    await toggleReminderCompleted(reminder);
                  }
                  clearSelection();
                } finally {
                  completing.current = false;
                }
              }}
            />
          ) : null}
          {actions.map((item) => (
            <TabBarButton
              style={tileStyle}
              fitLabel
              key={item.title}
              icon={item.icon}
              iconFamily={item.iconFamily}
              label={item.label}
              testID={`select-${item.icon}`}
              onPress={async () => {
                //@ts-ignore
                menuRef.current?.hide();
                if (Platform.OS === "ios") await sleep(300);
                item.onPress();
              }}
            />
          ))}
          <TabBarButton
            style={tileStyle}
            fitLabel
            icon="close"
            label={strings.close()}
            onPress={() => {
              clearSelection();
            }}
          />
        </View>
      </View>
    );
  }
);

SelectionHeader.displayName = "SelectionHeader";

export default SelectionHeader;
