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

import { Tag, VirtualizedGrouping } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { useEffect } from "react";
import { KeyboardAvoidingView, Platform, TextInput, View } from "react-native";
import { DatabaseLogger, db } from "../../common/database";
import { useDBItem, useTotalNotes } from "../../hooks/use-db-item";
import useGlobalSafeAreaInsets from "../../hooks/use-global-safe-area-insets";
import { TaggedNotes } from "../../screens/notes/tagged";
import { presentDialog } from "../dialog/functions";
import Navigation from "../../services/navigation";
import useNavigationStore from "../../stores/use-navigation-store";
import { useTags, useTagStore } from "../../stores/use-tag-store";
import { AppFontSize } from "../../utils/size";
import { Properties } from "../properties";
import AppIcon from "../ui/AppIcon";
import { Pressable } from "../ui/pressable";
import Paragraph from "../ui/typography/paragraph";
import { SideMenuHeader } from "./side-menu-header";
import { SideMenuListEmpty } from "./side-menu-list-empty";
import { SideMenuSortButton } from "./sort-button";
import { useSideMenuTagsSelectionStore } from "./stores";
import { LegendList, LegendListRenderItemProps } from "@legendapp/list";
import { useRelationStore } from "../../stores/use-relation-store";
import { Radius, Spacing } from "../../common/design/spacing";
import { createFormRef, validators } from "../ui/input/form-input";
import { ToastManager } from "../../services/event-manager";

const TagItem = (props: {
  tags: VirtualizedGrouping<Tag>;
  id: number | string;
}) => {
  const { colors } = useThemeColors();
  const [item] = useDBItem(props.id, "tag", props.tags);
  const isSelected = useSideMenuTagsSelectionStore((state) =>
    item?.id ? state.selection[item.id] === "selected" : false
  );
  const enabled = useSideMenuTagsSelectionStore((state) => state.enabled);
  const isFocused = useNavigationStore(
    (state) => state.focusedRouteId === item?.id
  );
  const totalNotes = useTotalNotes("tag");
  const totalNotesRef = React.useRef(totalNotes);
  totalNotesRef.current = totalNotes;
  const updater = useRelationStore((state) => state.updater);

  useEffect(() => {
    if (item?.id) {
      totalNotesRef.current?.getTotalNotes([item?.id]);
    }
  }, [item, updater]);

  return (
    <View
      style={{
        paddingHorizontal: Spacing.LEVEL_2
      }}
    >
      {item ? (
        <Pressable
          type={isFocused || isSelected ? "selected" : "transparent"}
          onLongPress={() => {
            Properties.present(item, false, [
              {
                id: "select",
                title: strings.select(),
                icon: "check-square-offset",
                checkedState: {
                  subscribe: useSideMenuTagsSelectionStore.subscribe,
                  get: () => {
                    const s = useSideMenuTagsSelectionStore.getState();
                    return !!s.enabled && s.selection[item.id] === "selected";
                  }
                },
                onPress: () => {
                  const store = useSideMenuTagsSelectionStore;
                  const s = store.getState();
                  if (s.enabled && s.selection[item.id] === "selected") {
                    s.markAs(item, "deselected");
                    if (store.getState().getSelectedItemIds().length === 0) {
                      store.setState({ enabled: false });
                    }
                    return;
                  }
                  if (!s.enabled) {
                    store.setState({ enabled: true, selection: {} });
                  }
                  store.getState().markAs(item, "selected");
                }
              }
            ]);
          }}
          testID={`tag-item-${props.id}`}
          onPress={() => {
            if (enabled) {
              useSideMenuTagsSelectionStore
                .getState()
                .markAs(item, isSelected ? "deselected" : "selected");
              if (
                useSideMenuTagsSelectionStore.getState().getSelectedItemIds()
                  .length === 0
              ) {
                useSideMenuTagsSelectionStore.setState({
                  enabled: false
                });
              }
            } else {
              TaggedNotes.navigate(item, false);
              Navigation.closeDrawer();
            }
          }}
          style={{
            justifyContent: "space-between",
            width: "100%",
            alignItems: "center",
            flexDirection: "row",
            borderRadius: Radius.XS,
            paddingHorizontal: Spacing.LEVEL_1,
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
            <AppIcon
              size={16}
              color={isFocused ? colors.selected.icon : colors.primary.icon}
              name="shopping-mode"
              iconFamily="notesnook"
            />

            <Paragraph
              color={
                isFocused ? colors.selected.paragraph : colors.primary.paragraph
              }
              size={AppFontSize.sm}
              style={{
                flexShrink: 1
              }}
            >
              {item?.title}
            </Paragraph>
          </View>

          {enabled ? (
            <AppIcon
              name={isSelected ? "checkbox" : "box-empty"}
              iconFamily="notesnook"
              size={16}
              color={
                isSelected
                  ? [colors.selected.accent, colors.selected.accentForeground]
                  : colors.primary.icon
              }
            />
          ) : (
            <>
              {item?.id && totalNotes.totalNotes?.(item?.id) !== undefined ? (
                <Paragraph
                  fontSize="XS"
                  color={
                    isFocused
                      ? colors.selected.paragraph
                      : colors.primary.paragraph
                  }
                  style={{
                    marginLeft: Spacing.LEVEL_1
                  }}
                >
                  {totalNotes.totalNotes(item?.id)}
                </Paragraph>
              ) : null}
            </>
          )}
        </Pressable>
      ) : (
        <View style={{ padding: Spacing.LEVEL_1 }}>
          <Paragraph size={AppFontSize.sm}> </Paragraph>
        </View>
      )}
    </View>
  );
};

export const SideMenuTags = () => {
  const [tags, isLoading] = useTags();
  const { colors } = useThemeColors();
  const insets = useGlobalSafeAreaInsets();
  const [filteredTags, setFilteredTags] = React.useState(tags);
  const [loading, setLoading] = React.useState(true);
  const searchTimer = React.useRef<NodeJS.Timeout>(undefined);
  const lastQuery = React.useRef<string>(undefined);

  useEffect(() => {
    useSideMenuTagsSelectionStore.setState({
      selectAll: async () => {
        const tags = await db.tags.all.items();
        const allSelected = tags.every((tag) => {
          return (
            useSideMenuTagsSelectionStore.getState().selection[tag.id] ===
            "selected"
          );
        });

        if (allSelected) {
          useSideMenuTagsSelectionStore.getState().setSelection({});
          useSideMenuTagsSelectionStore.setState({ enabled: false });
        } else {
          useSideMenuTagsSelectionStore.getState().setSelection(
            tags.reduce((acc: any, tag) => {
              acc[tag.id] = "selected";
              return acc;
            }, {})
          );
        }
      }
    });
  }, []);

  const updateTags = React.useCallback(() => {
    if (lastQuery.current) {
      db.lookup
        .tags(lastQuery.current.trim())
        .sorted(db.settings.getGroupOptions("tags"))
        .then(async (filtered) => {
          setFilteredTags(filtered);
        });
    } else {
      setFilteredTags(tags);
    }
    setLoading(false);
  }, [tags]);

  const onPressAddTag = React.useCallback(() => {
    presentDialog({
      title: strings.addTag(),
      form: {
        formRef: createFormRef({
          title: ""
        }),
        items: [
          {
            label: strings.enterTitle(),
            name: "title",
            placeholder: strings.tagTitlePlaceholder(),
            ref: React.createRef(),
            validators: [validators.required(strings.titleIsRequired())],
            inputProps: {
              autoCapitalize: "none"
            }
          }
        ],
        onFormSubmit: async (form) => {
          try {
            if (!form.validate()) return false;
            await db.tags.add({
              title: form.getValue("title").trim()
            });
            useTagStore.getState().refresh();
            ToastManager.show({
              message: strings.actions.created.tag(1),
              type: "success"
            });
            return true;
          } catch (e) {
            form.setError("title", (e as Error).message);
            return false;
          }
        }
      },
      positiveText: strings.add()
    });
  }, []);

  useEffect(() => {
    if (!isLoading) {
      updateTags();
    }
  }, [updateTags, isLoading]);

  const renderItem = React.useCallback(
    (info: LegendListRenderItemProps<any, any>) => {
      return <TagItem id={info.index} tags={filteredTags!} />;
    },
    [filteredTags]
  );
  return (
    <KeyboardAvoidingView
      style={{ height: "100%" }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={
        Platform.OS === "android" ? 64 : Math.max(insets.top, Spacing.LEVEL_4)
      }
    >
      {!tags || tags?.placeholders.length === 0 ? (
        <SideMenuListEmpty
          placeholderTitle={strings.noTagsYet()}
          placeholderBody={strings.tagsEmptyBody()}
          placeholderButtonTitle={strings.addTag()}
          onPressPlaceholderButton={onPressAddTag}
          isLoading={loading}
        />
      ) : (
        <>
          <LegendList
            style={{ flex: 1 }}
            data={filteredTags?.placeholders || []}
            extraData={filteredTags}
            bounces={false}
            keyboardShouldPersistTaps="handled"
            estimatedItemSize={35}
            bouncesZoom={false}
            overScrollMode="never"
            contentContainerStyle={
              !filteredTags?.placeholders.length && lastQuery.current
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
                placeholder={strings.filterTags()}
                style={{
                  flex: 1,
                  fontFamily: "Inter-Regular",
                  fontSize: AppFontSize.sm,
                  color: colors.primary.paragraph,
                  paddingTop: 0,
                  paddingBottom: 0
                }}
                cursorColor={colors.primary.accent}
                onChangeText={async (value) => {
                  searchTimer.current && clearTimeout(searchTimer.current);
                  searchTimer.current = setTimeout(async () => {
                    try {
                      lastQuery.current = value;
                      updateTags();
                    } catch (e) {
                      DatabaseLogger.error(e);
                    }
                  }, 100);
                }}
                placeholderTextColor={colors.primary.placeholder}
              />

              <SideMenuSortButton type="tag" />
            </View>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
};
