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

import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { useCallback, useEffect, useState } from "react";
import { Platform, View, ViewStyle } from "react-native";
import { notesnook } from "../../../e2e/test.ids";
import { Radius, Spacing } from "../../common/design/spacing";
import { FontSizes } from "../../common/design/font";
import {
  eSubscribeEvent,
  eUnSubscribeEvent
} from "../../services/event-manager";
import Navigation from "../../services/navigation";
import { RouteName } from "../../stores/use-navigation-store";
import { useSelectionStore } from "../../stores/use-selection-store";
import { useSettingStore } from "../../stores/use-setting-store";
import { eScrollEvent } from "../../utils/events";
import { fluidTabsRef } from "../../utils/global-refs";
import { IconButton, IconButtonProps } from "../ui/icon-button";
import Heading from "../ui/typography/heading";

// width of one header icon button (icon + padding on both sides) in canGoBack layout
const HEADER_ICON_WIDTH = FontSizes.MD + Spacing.LEVEL_1 * 2;

export const Header = ({
  renderedInRoute,
  onLeftMenuButtonPress,
  title,
  id,
  canGoBack,
  hasSearch,
  onSearch,
  rightButtons,
  style
}: {
  onLeftMenuButtonPress?: () => void;
  renderedInRoute?: RouteName;
  id?: string;
  title?: string;
  canGoBack?: boolean;
  onPressDefaultRightButton?: () => void;
  hasSearch?: boolean;
  onSearch?: () => void;
  rightButtons?: IconButtonProps[];
  style?: ViewStyle;
}) => {
  const { colors } = useThemeColors();
  const [borderHidden, setBorderHidden] = useState(true);
  const [selectedItemsList, selectionMode] = useSelectionStore((state) => [
    state.selectedItemsList,
    state.selectionMode
  ]);

  const deviceMode = useSettingStore((state) => state.deviceMode);
  const isTablet = deviceMode === "tablet";

  const onScroll = useCallback(
    (data: { x: number; y: number; id?: string; route: string }) => {
      if (data.route !== renderedInRoute || data.id !== id) return;
      if (data.y > 150) {
        if (!borderHidden) return;
        setBorderHidden(false);
      } else {
        if (borderHidden) return;
        setBorderHidden(true);
      }
    },
    [borderHidden, id, renderedInRoute]
  );

  useEffect(() => {
    eSubscribeEvent(eScrollEvent, onScroll);
    return () => {
      eUnSubscribeEvent(eScrollEvent, onScroll);
    };
  }, [borderHidden, onScroll]);

  const _onLeftButtonPress = () => {
    if (onLeftMenuButtonPress) return onLeftMenuButtonPress();

    if (!canGoBack) {
      if (fluidTabsRef.current?.isDrawerOpen()) {
        Navigation.closeDrawer();
      } else {
        Navigation.openDrawer();
      }
      return;
    }
    Navigation.goBack();
  };

  // the empty placeholder takes the width of one icon
  const rightIconCount =
    (rightButtons?.length || (!hasSearch ? 1 : 0)) + (hasSearch ? 1 : 0);

  return (
    <View
      style={{
        paddingHorizontal: Spacing.LEVEL_3,
        marginTop: Platform.OS === "android" ? Spacing.LEVEL_0 : 0
      }}
    >
      <View
        style={[
          {
            flexDirection: "row",
            justifyContent: "space-between",
            borderRadius: Radius.XS,
            paddingHorizontal: style?.backgroundColor ? 0 : Spacing.LEVEL_2,
            paddingVertical: canGoBack ? Spacing.LEVEL_1_10 : Spacing.LEVEL_3,
            backgroundColor: colors.secondary.background,
            alignItems: "center"
          },
          style
        ]}
        testID="search-header"
      >
        <View
          style={
            canGoBack
              ? {
                  flex: 1,
                  flexDirection: "row",
                  marginLeft: -Spacing.LEVEL_1,
                  // flex: 1 has a 0 basis, don't let a long title squeeze
                  // the icons out
                  minWidth: HEADER_ICON_WIDTH
                }
              : undefined
          }
        >
          {isTablet && !canGoBack ? null : (
            <IconButton
              testID={notesnook.ids.default.header.buttons.left}
              left={40}
              top={40}
              onPress={_onLeftButtonPress}
              onLongPress={() => {
                Navigation.popToTop();
              }}
              padding={canGoBack ? Spacing.LEVEL_1 : undefined}
              size={FontSizes.MD}
              name={canGoBack ? "arrow-left" : "menu"}
              iconFamily="notesnook"
              color={colors.primary.icon}
            />
          )}
        </View>

        {!title ? (
          <View
            style={{
              width: 100,
              backgroundColor: colors.primary.hover,
              height: 10,
              borderRadius: 100
            }}
          />
        ) : (
          <Heading
            fontSize="XL"
            lineHeight="120%"
            numberOfLines={1}
            style={{
              flexShrink: 1,
              textAlign: "center",
              marginHorizontal: Spacing.LEVEL_2
            }}
          >
            {selectionMode
              ? strings.itemsSelected(selectedItemsList.length)
              : title}
          </Heading>
        )}

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-end",
            flex: canGoBack ? 1 : undefined,
            minWidth: canGoBack
              ? HEADER_ICON_WIDTH * rightIconCount
              : undefined,
            marginRight: canGoBack ? -Spacing.LEVEL_1 : 0
          }}
        >
          {rightButtons?.length ? (
            rightButtons.map((button) => (
              <IconButton
                key={button.name}
                color={colors.primary.icon}
                padding={canGoBack ? Spacing.LEVEL_1 : undefined}
                {...button}
              />
            ))
          ) : !hasSearch ? (
            <View
              style={{
                width: canGoBack
                  ? FontSizes.MD + Spacing.LEVEL_1 * 2
                  : Spacing.LEVEL_4,
                height: Spacing.LEVEL_4
              }}
            />
          ) : null}

          {hasSearch ? (
            <IconButton
              color={colors.primary.icon}
              size={FontSizes.MD}
              onPress={() => {
                onSearch?.();
              }}
              iconFamily="notesnook"
              name="search"
            />
          ) : null}
        </View>
      </View>
    </View>
  );
};
