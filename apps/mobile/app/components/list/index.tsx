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

import {
  GroupingByIdKey,
  GroupingKey,
  Item,
  VirtualizedGrouping
} from "@notesnook/core";
import { useThemeColors } from "@notesnook/theme";
import { LegendList, LegendListRenderItemProps } from "@legendapp/list";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  RefreshControl,
  View
} from "react-native";
import { notesnook } from "../../../e2e/test.ids";
import { useGroupOptions } from "../../hooks/use-group-options";
import { eSendEvent } from "../../services/event-manager";
import Sync from "../../services/sync";
import { RouteName } from "../../stores/use-navigation-store";
import { useSettingStore } from "../../stores/use-setting-store";
import { eScrollEvent } from "../../utils/events";
import { fluidTabsRef } from "../../utils/global-refs";
import { Header } from "../list-items/headers/header";
import { Empty, PlaceholderData } from "./empty";
import { ListItemWrapper } from "./list-item.wrapper";
import { ScrollView } from "react-native-actions-sheet";
import { Spacing } from "../../common/design/spacing";
import LineSeparator from "../ui/seperator/line-separator";

type ListProps = {
  data: VirtualizedGrouping<Item> | undefined;
  dataType: Item["type"];
  mode?: "drawer" | "sheet";
  onRefresh?: () => void;
  loading?: boolean;
  headerTitle?: string;
  customAccentColor?: string;
  renderedInRoute?: RouteName;
  CustomLisHeader?: React.JSX.Element;
  isRenderedInActionSheet?: boolean;
  CustomListComponent?: React.JSX.ElementType;
  placeholder?: PlaceholderData;
  groupType: GroupingKey;
  id?: string;
  type?: GroupingByIdKey;
  hideHeaderTopBorder?: boolean;
};

const onMomentumScrollEnd = () => {
  fluidTabsRef.current?.unlock();
};

export default function List(props: ListProps) {
  const { colors } = useThemeColors();
  const scrollRef = useRef(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  const onHeaderLayout = useCallback(
    (event: LayoutChangeEvent) =>
      setHeaderHeight(event.nativeEvent.layout.height),
    []
  );
  const [notesListMode, notebooksListMode] = useSettingStore((state) => [
    state.settings.notesListMode,
    state.settings.notebooksListMode
  ]);

  const isCompactModeEnabled =
    (props.dataType === "note" && notesListMode === "compact") ||
    props.dataType === "notebook" ||
    notebooksListMode === "compact";

  const groupOptions = useGroupOptions(props.groupType, props.id, props.type);

  const _onRefresh = async () => {
    Sync.run("global", false, "full", () => {
      props.onRefresh?.();
    });
  };

  const getItemType = React.useCallback(
    (item: number | boolean, index: number) => {
      return props.data?.type(index);
    },
    [props.data]
  );

  const renderItem = React.useCallback(
    (itemProps: LegendListRenderItemProps<any, any>) => {
      return (
        <ListItemWrapper
          index={itemProps.index}
          isSheet={props.isRenderedInActionSheet || false}
          items={props.data}
          groupId={props.id}
          groupOptions={groupOptions}
          group={props.groupType as GroupingKey}
          renderedInRoute={props.renderedInRoute}
          customAccentColor={props.customAccentColor}
          dataType={props.dataType}
          type={props.type}
          scrollRef={scrollRef}
        />
      );
    },
    [
      props.isRenderedInActionSheet,
      props.data,
      props.id,
      props.groupType,
      props.renderedInRoute,
      props.customAccentColor,
      props.dataType,
      groupOptions,
      props.type
    ]
  );

  const onListScroll = React.useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!event) return;
      eSendEvent(eScrollEvent, {
        y: event.nativeEvent.contentOffset.y,
        route: props.renderedInRoute,
        id: props.id || props.renderedInRoute
      });
    },
    [props.renderedInRoute, props.id]
  );

  useEffect(() => {
    eSendEvent(eScrollEvent, {
      y: 0,
      route: props.renderedInRoute,
      id: props.id || props.renderedInRoute
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <View
        style={{
          flex: 1
        }}
      >
        <LegendList
          ref={scrollRef}
          contentContainerStyle={{
            flexGrow: 1
          }}
          extraData={props.data}
          testID={notesnook.list.id}
          data={props.data?.placeholders || []}
          renderScrollComponent={
            props.isRenderedInActionSheet
              ? (props) => <ScrollView {...props} />
              : undefined
          }
          renderItem={renderItem}
          onScroll={onListScroll}
          nestedScrollEnabled={true}
          onMomentumScrollEnd={onMomentumScrollEnd}
          getItemType={getItemType}
          estimatedItemSize={isCompactModeEnabled ? 60 : 120}
          directionalLockEnabled={true}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="interactive"
          ListEmptyComponent={
            <View
              style={{
                flex: 1,
                // Offset the list header so the empty state is centred in the
                // whole list viewport instead of the space below the header.
                // Custom headers (e.g. notebook) can be tall, so skip them.
                paddingBottom: props.CustomLisHeader ? 0 : headerHeight
              }}
            >
              <Empty
                loading={props.loading}
                title={props.headerTitle}
                dataType={props.dataType}
                color={props.customAccentColor}
                placeholder={props.placeholder}
                screen={props.renderedInRoute}
              />
            </View>
          }
          ListFooterComponent={
            <View
              style={{ height: props.data?.placeholders?.length ? 100 : 0 }}
            />
          }
          refreshControl={
            props.isRenderedInActionSheet ? (
              <></>
            ) : (
              <RefreshControl
                tintColor={colors.primary.accent}
                colors={[colors.primary.accent]}
                progressBackgroundColor={colors.secondary.background}
                onRefresh={_onRefresh}
                refreshing={false}
              />
            )
          }
          ListHeaderComponent={
            <View onLayout={onHeaderLayout}>
              {!props.hideHeaderTopBorder ? (
                <LineSeparator
                  paddingVertical={Spacing.LEVEL_3}
                  paddingHorizontal={Spacing.LEVEL_3}
                />
              ) : null}

              {props.CustomLisHeader ? (
                props.CustomLisHeader
              ) : !props.headerTitle ? null : (
                <Header
                  color={props.customAccentColor}
                  screen={props.renderedInRoute}
                />
              )}
            </View>
          }
        />
      </View>
    </>
  );
}
