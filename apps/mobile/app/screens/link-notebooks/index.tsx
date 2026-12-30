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
import React, { useCallback, useEffect, useRef } from "react";
import { ActivityIndicator, View } from "react-native";
import { FlatList } from "react-native-actions-sheet";
import {
  SafeAreaView,
  useSafeAreaInsets
} from "react-native-safe-area-context";
import { db } from "../../common/database";
import { FontSizes } from "../../common/design/font";
import { Radius, Spacing } from "../../common/design/spacing";
import Navigation, { NavigationProps } from "../../services/navigation";
import {
  createNotebookTreeStores,
  TreeItem
} from "../../stores/create-notebook-tree-stores";
import { ItemSelection } from "../../stores/item-selection-store";
import { useNotebooks } from "../../stores/use-notebook-store";
import { useRelationStore } from "../../stores/use-relation-store";
import { updateNotebook } from "../../utils/notebooks";
import { Header } from "../../components/header";
import { NotebookItem } from "../../components/side-menu/notebook-item";
import { Button } from "../../components/ui/button";
import Input from "../../components/ui/input";
import Paragraph from "../../components/ui/typography/paragraph";
import { AddNotebookSheet } from "../../components/sheets/add-notebook";
import { Notice } from "../../components/ui/notice";
import { useNavigationFocus } from "../../hooks/use-navigation-focus";
import { isFeatureAvailable } from "@notesnook/common";
import {
  sendItemUpdateEvent,
  ToastManager
} from "../../services/event-manager";
import PaywallSheet from "../../components/sheets/paywall";

const {
  useNotebookExpandedStore,
  useNotebookSelectionStore,
  useNotebookTreeStore
} = createNotebookTreeStores(true, true, "link-notebooks-expanded-store");

async function updateInitialSelectionState(items: string[]) {
  const relations = await db.relations
    .to(
      {
        type: "note",
        ids: items
      },
      "notebook"
    )
    .get();

  const initialSelectionState: ItemSelection = {};
  const notebookIds = [
    ...new Set(relations.map((relation) => relation.fromId))
  ];

  for (const id of notebookIds) {
    const all = items.every((noteId) => {
      return (
        relations.findIndex(
          (relation) => relation.fromId === id && relation.toId === noteId
        ) > -1
      );
    });
    if (all) {
      initialSelectionState[id] = "selected";
    } else {
      initialSelectionState[id] = "intermediate";
    }
  }
  useNotebookSelectionStore.setState({
    initialState: initialSelectionState,
    selection: { ...initialSelectionState },
    multiSelect: relations.length > 1
  });
}

const LinkNotebooks = (props: NavigationProps<"LinkNotebooks">) => {
  const noteIds = props.route.params?.noteIds;
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const [notebooks, loading] = useNotebooks();
  const tree = useNotebookTreeStore((state) => state.tree);
  const searchQuery = useRef("");
  const searchTimer = useRef<NodeJS.Timeout>(undefined);
  const [filteredNotebooks, setFilteredNotebooks] = React.useState(notebooks);

  useNavigationFocus(props.navigation, { focusOnInit: true });
  const loadRootNotebooks = React.useCallback(async () => {
    if (!filteredNotebooks) return;
    const _notebooks: Notebook[] = [];
    for (let i = 0; i < filteredNotebooks.placeholders.length; i++) {
      _notebooks[i] = (await filteredNotebooks?.item(i))?.item as Notebook;
    }
    const items = await useNotebookTreeStore
      .getState()
      .addNotebooks("root", _notebooks, 0);
    useNotebookTreeStore.getState().setTree(items);
  }, [filteredNotebooks]);

  const updateNotebooks = React.useCallback(() => {
    if (searchQuery.current) {
      db.lookup
        .notebooks(searchQuery.current)
        .sorted()
        .then((filtered) => {
          setFilteredNotebooks(filtered);
        });
    } else {
      setFilteredNotebooks(notebooks);
    }
  }, [notebooks]);

  useEffect(() => {
    updateNotebooks();
  }, [updateNotebooks]);

  useEffect(() => {
    (async () => {
      if (!loading) {
        loadRootNotebooks();
      }
    })();
  }, [loadRootNotebooks, loading]);

  const multiSelect = useNotebookSelectionStore((state) => state.multiSelect);

  const hasSelection = useNotebookSelectionStore((state) =>
    Object.keys(state.selection).some(
      (key) =>
        state.selection[key] && state.selection[key] !== state.initialState[key]
    )
  );

  useEffect(() => {
    updateInitialSelectionState(noteIds);
    return () => {
      useNotebookSelectionStore.setState({
        initialState: {},
        selection: {},
        multiSelect: false,
        canEnableMultiSelectMode: true
      });
    };
  }, [noteIds]);

  const onSave = async () => {
    const selectionState = useNotebookSelectionStore.getState();
    const changedNotebooks = { ...selectionState.selection };

    if (!selectionState.multiSelect) {
      for (const id in selectionState.initialState) {
        if (
          selectionState.initialState[id] === "selected" &&
          changedNotebooks[id] !== "selected"
        ) {
          changedNotebooks[id] = "deselected";
        }
      }
    }

    for (const id in changedNotebooks) {
      const item = await db.notebooks.notebook(id);
      if (!item) continue;
      if (changedNotebooks[id] === "selected") {
        for (const id of noteIds) {
          await db.relations.add(item, { id: id, type: "note" });
          updateNotebook(item.id);
        }
      } else if (changedNotebooks[id] === "deselected") {
        for (const id of noteIds) {
          await db.relations.unlink(item, { id: id, type: "note" });
          updateNotebook(item.id);
        }
      }
      sendItemUpdateEvent(id, "notebook");
    }

    Navigation.queueRoutesForUpdate();
    useRelationStore.getState().update();
    Navigation.goBack();
  };

  const renderNotebook = useCallback(
    ({ item, index }: { item: TreeItem; index: number }) => (
      <NotebookItemWrapper item={item} index={index} />
    ),
    []
  );

  const onCreateNotebook = async () => {
    const notebooksFeature = await isFeatureAvailable("notebooks");
    if (!notebooksFeature.isAllowed) {
      ToastManager.show({
        message: notebooksFeature.error,
        type: "info",
        context: "local",
        actionText: strings.upgrade(),
        func: () => {
          ToastManager.hide();
          PaywallSheet.present(notebooksFeature);
        }
      });
      return;
    }
    AddNotebookSheet.present(
      undefined,
      undefined,
      "global",
      undefined,
      true,
      searchQuery.current
    );
  };

  return (
    <SafeAreaView
      style={{
        gap: Spacing.LEVEL_2,
        flex: 1,
        backgroundColor: colors.primary.background
      }}
    >
      <Header
        title={strings.addToNotebook()}
        canGoBack
        style={{
          backgroundColor: colors.primary.background
        }}
        rightButtons={
          hasSelection
            ? [
                {
                  name: "arrow-counter-clockwise",
                  iconFamily: "notesnook",
                  size: 20,
                  onPress: () => {
                    updateInitialSelectionState(noteIds);
                  }
                }
              ]
            : undefined
        }
      />
      <FlatList
        data={tree}
        windowSize={3}
        style={{
          width: "100%"
        }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View
            style={{
              paddingHorizontal: Spacing.LEVEL_3,
              width: "100%",
              paddingBottom: Spacing.LEVEL_3,
              gap: Spacing.LEVEL_3
            }}
          >
            <Input
              placeholder={strings.searchNotebooks()}
              fontSize={FontSizes.SM}
              placeholderTextColor={colors.primary.paragraph}
              onChangeText={(value) => {
                searchQuery.current = value;
                searchTimer.current = setTimeout(() => {
                  updateNotebooks();
                }, 300);
              }}
              containerStyle={{
                backgroundColor: colors.secondary.background,
                borderRadius: Radius.S
              }}
              button={{
                icon: "plus",
                onPress: onCreateNotebook,
                color: colors.primary.icon,
                size: FontSizes.MD,
                padding: Spacing.LEVEL_0
              }}
            />

            <View
              style={{
                height: 1,
                backgroundColor: colors.primary.separator
              }}
            />

            {!multiSelect ? (
              <Notice
                text={strings.enableMultiSelect()}
                type="information"
                size="small"
              />
            ) : null}
          </View>
        }
        renderItem={renderNotebook}
        ListEmptyComponent={
          <View
            style={{
              flex: 1,
              justifyContent: "center",
              alignItems: "center",
              paddingHorizontal: Spacing.LEVEL_3
            }}
          >
            {loading ? (
              <ActivityIndicator
                size={FontSizes.LG}
                color={colors.primary.accent}
              />
            ) : (
              <Paragraph
                color={colors.secondary.paragraph}
                style={{ textAlign: "center" }}
              >
                {strings.emptyPlaceholders("notebook")}
              </Paragraph>
            )}
          </View>
        }
      />

      {loading || notebooks?.placeholders.length ? (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.primary.separator,
            backgroundColor: colors.primary.background,
            padding: Spacing.LEVEL_3,
            paddingTop: Spacing.LEVEL_2,
            paddingBottom: insets.bottom ? 0 : Spacing.LEVEL_2
          }}
        >
          <Button
            testID="floating-save-button"
            title={strings.saveChanges()}
            type="accent"
            width="100%"
            disabled={!hasSelection}
            onPress={() => onSave()}
          />
        </View>
      ) : null}
    </SafeAreaView>
  );
};

const NotebookItemWrapper = React.memo(
  ({
    item,
    index,
    onPress
  }: {
    item: TreeItem;
    index: number;
    onPress?: () => void;
  }) => {
    const expanded = useNotebookExpandedStore(
      (state) => state.expanded[item.notebook.id]
    );
    const disableExpand = useNotebookTreeStore((state) => state.isSearching);

    const selectionEnabled = useNotebookSelectionStore(
      (state) => state.enabled
    );
    const selected = useNotebookSelectionStore(
      (state) => state.selection[item.notebook.id] === "selected"
    );

    const onItemUpdate = React.useCallback(async () => {
      const notebook = await db.notebooks.notebook(item.notebook.id);
      if (notebook) {
        useNotebookTreeStore.getState().updateItem(item.notebook.id, notebook);
        if (expanded) {
          useNotebookTreeStore
            .getState()
            .setTree(
              await useNotebookTreeStore
                .getState()
                .fetchAndAdd(item.notebook.id, item.depth + 1)
            );
        }
      } else {
        useNotebookTreeStore.getState().removeItem(item.notebook.id);
      }
    }, [expanded, item.depth, item.notebook.id]);

    return (
      <View
        style={{
          paddingHorizontal: Spacing.LEVEL_3
        }}
      >
        <NotebookItem
          item={item}
          index={index}
          selectionCheckboxLocation="left"
          expanded={expanded}
          onToggleExpanded={async () => {
            useNotebookExpandedStore.getState().setExpanded(item.notebook.id);
            if (!expanded) {
              useNotebookTreeStore
                .getState()
                .setTree(
                  await useNotebookTreeStore
                    .getState()
                    .fetchAndAdd(item.notebook.id, item.depth + 1)
                );
            } else {
              useNotebookTreeStore.getState().removeChildren(item.notebook.id);
            }
          }}
          onLongPress={() => {
            useNotebookSelectionStore.setState({
              multiSelect: !useNotebookSelectionStore.getState().multiSelect
            });

            const state = useNotebookSelectionStore.getState();
            useNotebookSelectionStore
              .getState()
              .markAs(
                item.notebook,
                !selected
                  ? "selected"
                  : !state.initialState[item.notebook.id]
                    ? undefined
                    : "deselected"
              );
          }}
          style={{
            paddingVertical: Spacing.LEVEL_1
          }}
          subNotebookButtonStyle={{
            paddingVertical: Spacing.LEVEL_1
          }}
          canDisableSelectionMode={false}
          selected={selected}
          selectionEnabled={selectionEnabled}
          selectionStore={useNotebookSelectionStore}
          onItemUpdate={onItemUpdate}
          disableExpand={disableExpand}
          focused={false}
          onPress={onPress}
          onAddNotebook={async () => {
            const notebooksFeature = await isFeatureAvailable("notebooks");
            if (!notebooksFeature.isAllowed) {
              ToastManager.show({
                message: notebooksFeature.error,
                type: "info",
                context: "local",
                actionText: strings.upgrade(),
                func: () => {
                  ToastManager.hide();
                  PaywallSheet.present(notebooksFeature);
                }
              });
              return;
            }
            AddNotebookSheet.present(undefined, item.notebook, "global");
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
export default LinkNotebooks;
