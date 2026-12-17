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
import React, { useEffect } from "react";
import { View, ViewStyle } from "react-native";
import { StoreApi, UseBoundStore } from "zustand";
import { useTotalNotes } from "../../hooks/use-db-item";
import {
  eSubscribeEvent,
  eUnSubscribeEvent
} from "../../services/event-manager";
import { TreeItem } from "../../stores/create-notebook-tree-stores";
import { SelectionStore } from "../../stores/item-selection-store";
import { eOnNotebookUpdated } from "../../utils/events";
import { AppFontSize, defaultBorderRadius } from "../../utils/size";
import AppIcon from "../ui/AppIcon";
import { IconButton } from "../ui/icon-button";
import { Pressable } from "../ui/pressable";
import Paragraph from "../ui/typography/paragraph";
import { useRelationStore } from "../../stores/use-relation-store";
import { Radius, Spacing } from "../../common/design/spacing";
import Heading from "../ui/typography/heading";
import { AddNotebookSheet } from "../sheets/add-notebook";
import { strings } from "@notesnook/intl";

export const NotebookItem = ({
  index,
  item,
  expanded,
  selected,
  onToggleExpanded,
  focused,
  selectionEnabled,
  selectionStore,
  onItemUpdate,
  onPress,
  onLongPress,
  onAddNotebook,
  canDisableSelectionMode,
  disableExpand,
  hideNoteCount,
  style,
  subNotebookButtonStyle,
  selectionCheckboxLocation = "right"
}: {
  index: number;
  item: TreeItem;
  expanded?: boolean;
  onToggleExpanded?: () => void;
  selected?: boolean;
  focused?: boolean;
  selectionEnabled?: boolean;
  selectionStore: UseBoundStore<StoreApi<SelectionStore>>;
  onItemUpdate: (id?: string) => void;
  onPress?: () => void;
  onLongPress?: () => void;
  onAddNotebook?: () => void;
  canDisableSelectionMode?: boolean;
  disableExpand?: boolean;
  hideNoteCount?: boolean;
  style?: ViewStyle;
  subNotebookButtonStyle?: ViewStyle;
  selectionCheckboxLocation?: "left" | "right";
}) => {
  const notebook = item.notebook;
  const isFocused = focused;
  const { totalNotes, getTotalNotes } = useTotalNotes("notebook");
  const updater = useRelationStore((state) => state.updater);
  const getTotalNotesRef = React.useRef(getTotalNotes);
  getTotalNotesRef.current = getTotalNotes;
  const { colors } = useThemeColors();

  useEffect(() => {
    getTotalNotesRef.current([item.notebook.id]);
  }, [item.notebook, updater]);

  useEffect(() => {
    const onNotebookUpdate = (id?: string) => {
      if (id && id !== notebook.id) return;
      getTotalNotesRef.current([item.notebook.id]);
      onItemUpdate(id);
    };

    eSubscribeEvent(eOnNotebookUpdated, onNotebookUpdate);
    return () => {
      eUnSubscribeEvent(eOnNotebookUpdated, onNotebookUpdate);
    };
  }, [item.notebook.id, notebook.id, onItemUpdate]);

  const itemPadding =
    item.depth === 0
      ? undefined
      : item.depth < 6
        ? Spacing.LEVEL_3 * item.depth
        : Spacing.LEVEL_3 * 5;
  // Children of a depth >= 5 parent are capped at the same padding as the parent.
  const createRowIndent = item.depth < 5 ? Spacing.LEVEL_3 : 0;

  const showBookIcon =
    !selectionEnabled || selectionCheckboxLocation === "right";

  return (
    <View
      style={{
        paddingLeft: itemPadding,
        width: "100%",
        opacity: item.disabled ? 0.3 : 1
      }}
    >
      <View
        style={{
          flexDirection: "row"
        }}
      >
        {item.depth > 0 ? (
          <View
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              width: 1,
              backgroundColor: colors.primary.border
            }}
          />
        ) : null}
        <Pressable
          type={isFocused || selected ? "selected" : "transparent"}
          onLongPress={onLongPress}
          testID={`notebook-item-${item.depth}-${index}`}
          onPress={async () => {
            if (selectionEnabled) {
              const state = selectionStore.getState();

              if (selected) {
                state.markAs(item.notebook, "deselected");
              } else if (!state.multiSelect) {
                const keys = Object.keys(state.selection);
                const nextState: any = {};
                for (const key in keys) {
                  nextState[key] = !state.initialState[key]
                    ? undefined
                    : "deselected";
                }

                state.setSelection({
                  [item.notebook.id]: "selected",
                  ...nextState
                });
              } else {
                state.markAs(item.notebook, "selected");
              }

              if (
                selectionStore.getState().getSelectedItemIds().length === 0 &&
                canDisableSelectionMode
              ) {
                selectionStore.setState({
                  enabled: false
                });
              }
            } else {
              onPress?.();
            }
          }}
          style={{
            justifyContent: "space-between",
            flexShrink: 1,
            alignItems: "center",
            flexDirection: "row",
            borderRadius: Radius.XS,
            borderWidth: 0,
            paddingVertical: Spacing.LEVEL_1,
            paddingHorizontal: Spacing.LEVEL_1,
            marginBottom: Spacing.LEVEL_0,
            ...style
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
            {item.hasChildren ? (
              <IconButton
                size={AppFontSize.md}
                color={
                  selected || isFocused
                    ? colors.selected.icon
                    : colors.primary.icon
                }
                testID={`expand-notebook-${index}`}
                onPress={() => {
                  if (!disableExpand) {
                    onToggleExpanded?.();
                  }
                }}
                top={Spacing.LEVEL_1}
                bottom={Spacing.LEVEL_1}
                right={Spacing.LEVEL_0}
                left={Spacing.LEVEL_1}
                style={{
                  borderRadius: defaultBorderRadius,
                  width: Spacing.LEVEL_3,
                  height: Spacing.LEVEL_3
                }}
                iconFamily="notesnook"
                name={expanded ? "caret-down" : "caret-right"}
              />
            ) : showBookIcon ? (
              <AppIcon
                size={AppFontSize.md}
                color={
                  selected || isFocused
                    ? colors.selected.icon
                    : colors.primary.icon
                }
                style={{
                  borderRadius: defaultBorderRadius
                }}
                iconFamily="notesnook"
                name={"book"}
              />
            ) : (
              <View
                style={{ width: Spacing.LEVEL_3, height: Spacing.LEVEL_3 }}
              />
            )}

            {selectionEnabled && selectionCheckboxLocation === "left" ? (
              <View
                style={{
                  justifyContent: "center",
                  alignItems: "center"
                }}
              >
                <AppIcon
                  name={selected ? "checkbox" : "box-empty"}
                  iconFamily="notesnook"
                  size={AppFontSize.md}
                  color={
                    selected
                      ? [
                          colors.selected.accent,
                          colors.selected.accentForeground
                        ]
                      : colors.primary.icon
                  }
                />
              </View>
            ) : null}

            <Paragraph
              color={
                isFocused ? colors.selected.paragraph : colors.primary.paragraph
              }
              fontSize="SM"
              style={{ flexShrink: 1 }}
            >
              {notebook?.title}
            </Paragraph>
          </View>

          <View
            style={{
              gap: Spacing.LEVEL_1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center"
            }}
          >
            {selectionEnabled && selectionCheckboxLocation === "right" ? (
              <View
                style={{
                  justifyContent: "center",
                  alignItems: "center"
                }}
              >
                <AppIcon
                  name={selected ? "checkbox" : "box-empty"}
                  iconFamily="notesnook"
                  size={AppFontSize.md}
                  color={
                    selected
                      ? [
                          colors.selected.accent,
                          colors.selected.accentForeground
                        ]
                      : colors.primary.icon
                  }
                />
              </View>
            ) : null}

            {hideNoteCount || selectionEnabled ? null : (
              <Paragraph
                style={{
                  minWidth: Spacing.LEVEL_1
                }}
                fontSize="XS"
                color={
                  isFocused
                    ? colors.selected.paragraph
                    : colors.primary.paragraph
                }
              >
                {totalNotes?.(notebook?.id) || 0}
              </Paragraph>
            )}

            {onAddNotebook && !item.hasChildren ? (
              <IconButton
                name="plus"
                iconFamily="notesnook"
                size={AppFontSize.md}
                testID={`add-notebook-${index}`}
                color={colors.primary.icon}
                top={0}
                left={0}
                bottom={0}
                right={40}
                style={{
                  width: undefined,
                  height: undefined,
                  padding: Spacing.LEVEL_0,
                  marginLeft: Spacing.LEVEL_1,
                  borderRadius: Radius.XXS
                }}
                onPress={() => {
                  onAddNotebook();
                }}
              />
            ) : null}
          </View>
        </Pressable>
      </View>

      {expanded && item.hasChildren ? (
        <View
          style={{
            width: "100%",
            flexDirection: "row",
            paddingLeft: createRowIndent
          }}
        >
          <View
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: createRowIndent,
              width: 1,
              backgroundColor: colors.primary.border
            }}
          />
          <Pressable
            style={{
              flexDirection: "row",
              gap: Spacing.LEVEL_1,
              justifyContent: "flex-start",
              paddingVertical: Spacing.LEVEL_1,
              paddingHorizontal: Spacing.LEVEL_1,
              alignItems: "center",
              ...subNotebookButtonStyle
            }}
            onPress={() => {
              AddNotebookSheet.present(undefined, item.notebook);
            }}
          >
            <AppIcon
              name="plus"
              size={AppFontSize.md}
              color={colors.secondary.icon}
              iconFamily="notesnook"
            />
            <Heading
              fontSize="SM"
              fontFamily="REGULAR"
              color={colors.primary.paragraph}
            >
              {strings.createSubnotebook()}
            </Heading>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
};
