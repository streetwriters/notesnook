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

import { Notebook } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { useEffect, useState } from "react";
import { TextInput, View } from "react-native";
import { db } from "../../common/database";
import useGlobalSafeAreaInsets from "../../hooks/use-global-safe-area-insets";
import NotebookScreen from "../../screens/notebook";
import Navigation from "../../services/navigation";
import { TreeItem } from "../../stores/create-notebook-tree-stores";
import useNavigationStore from "../../stores/use-navigation-store";
import { useNotebooks } from "../../stores/use-notebook-store";
import { AppFontSize } from "../../utils/size";
import { Properties } from "../properties";
import { NotebookItem } from "./notebook-item";
import { SideMenuHeader } from "./side-menu-header";
import { SideMenuListEmpty } from "./side-menu-list-empty";
import { SideMenuSortButton } from "./sort-button";
import {
  useSideMenuNotebookExpandedStore,
  useSideMenuNotebookSelectionStore,
  useSideMenuNotebookTreeStore
} from "./stores";
import { LegendList } from "@legendapp/list";
import { useRelationStore } from "../../stores/use-relation-store";
import { AddNotebookSheet } from "../sheets/add-notebook";
import { Spacing } from "../../common/design/spacing";
import Paragraph from "../ui/typography/paragraph";
import { KeyboardAvoidingView, Platform } from "react-native";
useSideMenuNotebookSelectionStore.setState({
  multiSelect: true
});

export const SideMenuNotebooks = () => {
  const tree = useSideMenuNotebookTreeStore((state) => state.tree);
  const [notebooks, loading] = useNotebooks();
  const [isLoading, setIsLoading] = useState(true);
  const { colors } = useThemeColors();
  const insets = useGlobalSafeAreaInsets();
  const [filteredNotebooks, setFilteredNotebooks] = React.useState(notebooks);
  const searchTimer = React.useRef<NodeJS.Timeout>(undefined);
  const lastQuery = React.useRef<string>(undefined);
  const updater = useRelationStore((state) => state.updater);
  const loadRootNotebooks = React.useCallback(async () => {
    if (!filteredNotebooks) return;
    const _notebooks: Notebook[] = [];
    for (let i = 0; i < filteredNotebooks.placeholders.length; i++) {
      _notebooks[i] = (await filteredNotebooks?.item(i))?.item as Notebook;
    }
    const items = await useSideMenuNotebookTreeStore
      .getState()
      .addNotebooks("root", _notebooks, 0);
    useSideMenuNotebookTreeStore.getState().setTree(items);
  }, [filteredNotebooks]);

  const updateNotebooks = React.useCallback(() => {
    if (lastQuery.current) {
      db.lookup
        .notebooks(lastQuery.current)
        .sorted(db.settings.getGroupOptions("notebooks"))
        .then((filtered) => {
          setFilteredNotebooks(filtered);
        });
    } else {
      setFilteredNotebooks(notebooks);
    }
  }, [notebooks]);

  useEffect(() => {
    updateNotebooks();
  }, [updateNotebooks, updater]);

  useEffect(() => {
    (async () => {
      if (!loading) {
        loadRootNotebooks();
        setIsLoading(false);
      }
    })();
  }, [loadRootNotebooks, loading]);

  useEffect(() => {
    useSideMenuNotebookSelectionStore.setState({
      selectAll: async () => {
        const allNotebooks = await db.notebooks.all.items();
        const allSelected = allNotebooks.every((notebook) => {
          return (
            useSideMenuNotebookSelectionStore.getState().selection[
              notebook.id
            ] === "selected"
          );
        });

        if (allSelected) {
          useSideMenuNotebookSelectionStore.setState({
            selection: {},
            enabled: false
          });
          return;
        }

        useSideMenuNotebookSelectionStore.setState({
          selection: allNotebooks.reduce((acc: any, item) => {
            acc[item.id] = "selected";
            return acc;
          }, {})
        });
      }
    });
  }, []);

  const renderItem = React.useCallback(
    (info: { item: TreeItem; index: number }) => {
      return <NotebookItemWrapper index={info.index} item={info.item} />;
    },
    []
  );
  return (
    <KeyboardAvoidingView
      style={{ height: "100%" }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={
        Platform.OS === "android" ? 64 : Math.max(insets.top, Spacing.LEVEL_4)
      }
    >
      {!notebooks || notebooks.placeholders.length === 0 ? (
        <SideMenuListEmpty
          placeholderTitle={strings.noNotebooksYet()}
          placeholderBody={strings.notebooksEmptyBody()}
          placeholderButtonTitle={strings.createNotebook()}
          onPressPlaceholderButton={() => {
            AddNotebookSheet.present();
          }}
          isLoading={isLoading}
        />
      ) : (
        <>
          <LegendList
            style={{ flex: 1 }}
            data={tree}
            bounces={false}
            keyboardShouldPersistTaps="handled"
            bouncesZoom={false}
            overScrollMode="never"
            estimatedItemSize={30}
            contentContainerStyle={
              filteredNotebooks?.placeholders.length === 0 && lastQuery.current
                ? { flexGrow: 1 }
                : undefined
            }
            ListHeaderComponent={
              <View
                style={{
                  backgroundColor: colors.primary.background,
                  paddingBottom: Spacing.LEVEL_3
                }}
              >
                <SideMenuHeader />
              </View>
            }
            ListEmptyComponent={
              filteredNotebooks?.placeholders.length === 0 &&
              lastQuery.current ? (
                <View
                  style={{
                    flex: 1,
                    justifyContent: "center",
                    alignItems: "center",
                    paddingHorizontal: Spacing.LEVEL_3
                  }}
                >
                  <Paragraph
                    fontSize="SM"
                    color={colors.primary.paragraph}
                    style={{ textAlign: "center" }}
                  >
                    {strings.noResultsForSearch(lastQuery.current.trim())}
                  </Paragraph>
                </View>
              ) : null
            }
            renderItem={renderItem}
          />

          <View
            style={{
              borderTopColor: colors.primary.separator,
              borderTopWidth: 1
            }}
          >
            <View
              style={{
                width: "100%",
                backgroundColor: colors.primary.background,
                paddingHorizontal: Spacing.LEVEL_2,
                paddingVertical: Spacing.LEVEL_2,
                flexDirection: "row",
                justifyContent: "space-between"
              }}
            >
              <TextInput
                placeholder={strings.filterNotebooks()}
                style={{
                  flex: 1,
                  fontFamily: "Inter-Regular",
                  fontSize: AppFontSize.sm,
                  paddingTop: 0,
                  paddingBottom: 0,
                  color: colors.primary.paragraph
                }}
                cursorColor={colors.primary.accent}
                onChangeText={async (value: string) => {
                  searchTimer.current && clearTimeout(searchTimer.current);
                  searchTimer.current = setTimeout(async () => {
                    lastQuery.current = value;
                    updateNotebooks();
                  }, 500);
                }}
                placeholderTextColor={colors.primary.placeholder}
              />
              <SideMenuSortButton type="notebook" />
            </View>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
};

const NotebookItemWrapper = React.memo(
  ({ item, index }: { item: TreeItem; index: number }) => {
    const expanded = useSideMenuNotebookExpandedStore(
      (state) => state.expanded[item.notebook.id]
    );
    const disableExpand = useSideMenuNotebookTreeStore(
      (state) => state.isSearching
    );
    const selectionEnabled = useSideMenuNotebookSelectionStore(
      (state) => state.enabled
    );
    const selected = useSideMenuNotebookSelectionStore(
      (state) => state.selection[item.notebook.id] === "selected"
    );
    const focused = useNavigationStore(
      (state) => state.focusedRouteId === item.notebook.id
    );

    const onItemUpdate = React.useCallback(async () => {
      const notebook = await db.notebooks.notebook(item.notebook.id);
      if (notebook) {
        useSideMenuNotebookTreeStore
          .getState()
          .updateItem(item.notebook.id, notebook);
        if (expanded) {
          useSideMenuNotebookTreeStore
            .getState()
            .setTree(
              await useSideMenuNotebookTreeStore
                .getState()
                .fetchAndAdd(item.notebook.id, item.depth + 1)
            );
        }
      } else {
        useSideMenuNotebookTreeStore.getState().removeItem(item.notebook.id);
      }
    }, [expanded, item.depth, item.notebook.id]);

    return (
      <View
        style={{
          paddingHorizontal: Spacing.LEVEL_2
        }}
      >
        <NotebookItem
          item={item}
          index={index}
          expanded={expanded}
          onToggleExpanded={async () => {
            useSideMenuNotebookExpandedStore
              .getState()
              .setExpanded(item.notebook.id);
            if (!expanded) {
              useSideMenuNotebookTreeStore
                .getState()
                .setTree(
                  await useSideMenuNotebookTreeStore
                    .getState()
                    .fetchAndAdd(item.notebook.id, item.depth + 1)
                );
            } else {
              useSideMenuNotebookTreeStore
                .getState()
                .removeChildren(item.notebook.id);
            }
          }}
          disableExpand={disableExpand}
          selected={selected}
          selectionEnabled={selectionEnabled}
          selectionStore={useSideMenuNotebookSelectionStore}
          canDisableSelectionMode
          onItemUpdate={onItemUpdate}
          focused={focused}
          onPress={() => {
            NotebookScreen.navigate(item.notebook, false);
            Navigation.closeDrawer();
          }}
          onLongPress={() => {
            Properties.present(item.notebook, false, [
              {
                id: "select",
                title: strings.select(),
                icon: "check-square-offset",
                checkedState: {
                  subscribe: useSideMenuNotebookSelectionStore.subscribe,
                  get: () => {
                    const s = useSideMenuNotebookSelectionStore.getState();
                    return (
                      !!s.enabled &&
                      s.selection[item.notebook.id] === "selected"
                    );
                  }
                },
                onPress: () => {
                  const store = useSideMenuNotebookSelectionStore;
                  const s = store.getState();
                  if (
                    s.enabled &&
                    s.selection[item.notebook.id] === "selected"
                  ) {
                    s.markAs(item.notebook, "deselected");
                    if (store.getState().getSelectedItemIds().length === 0) {
                      store.setState({ enabled: false });
                    }
                    return;
                  }
                  if (!s.enabled) {
                    store.setState({ enabled: true, selection: {} });
                  }
                  store.getState().markAs(item.notebook, "selected");
                }
              }
            ]);
          }}
        />
      </View>
    );
  },
  (prev, next) => {
    return (
      prev.item.notebook.id === next.item.notebook.id &&
      prev.item.notebook.dateModified === next.item.notebook.dateModified &&
      prev.item.notebook.dateEdited === next.item.notebook.dateEdited &&
      prev.item.hasChildren === next.item.hasChildren &&
      prev.index === next.index &&
      prev.item.parentId === next.item.parentId
    );
  }
);
NotebookItemWrapper.displayName = "NotebookItemWrapper";
