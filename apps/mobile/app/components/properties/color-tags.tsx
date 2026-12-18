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

import { LegendList } from "@legendapp/list";
import { useIsFeatureAvailable } from "@notesnook/common";
import { Color, Note } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import Icon from "react-native-vector-icons/MaterialCommunityIcons";
import { notesnook } from "../../../e2e/test.ids";
import { db } from "../../common/database";
import { Spacing } from "../../common/design/spacing";
import {
  eSendEvent,
  sendItemUpdateEvent,
  ToastManager
} from "../../services/event-manager";
import Navigation from "../../services/navigation";
import { useMenuStore } from "../../stores/use-menu-store";
import { useRelationStore } from "../../stores/use-relation-store";
import { useSettingStore } from "../../stores/use-setting-store";
import { refreshNotesPage } from "../../utils/events";
import { AppFontSize } from "../../utils/size";
import ColorPicker from "../dialogs/color-picker";
import PaywallSheet from "../sheets/paywall";
import AppIcon from "../ui/AppIcon";
import { Pressable } from "../ui/pressable";

const ColorItem = ({ item, note }: { item: Color; note: Note }) => {
  const { colors } = useThemeColors();
  const [isLinked, setIsLinked] = useState<boolean>();
  const setColorNotes = useMenuStore((state) => state.setColorNotes);
  useEffect(() => {
    const checkIsLinked = async (color: Color) => {
      const hasRelation = await db.relations.from(color, "note").has(note.id);
      return hasRelation;
    };

    checkIsLinked(item).then((info) => setIsLinked(info));
  }, [item, note.id]);

  const toggleColor = async () => {
    await db.relations.to(note, "color").unlink();

    if (!isLinked) {
      await db.relations.add(item, note);
    }

    useRelationStore.getState().update();
    setColorNotes();
    Navigation.queueRoutesForUpdate();
    sendItemUpdateEvent(item.id, "color");
    eSendEvent(refreshNotesPage);
  };

  return (
    <Pressable
      type="accent"
      accentColor={item.colorCode}
      accentText={colors.static.white}
      testID={notesnook.ids.dialogs.actionsheet.color(item.colorCode)}
      key={item.id}
      onPress={toggleColor}
      style={{
        width: Spacing.LEVEL_8,
        height: Spacing.LEVEL_8,
        borderRadius: 100,
        justifyContent: "center",
        alignItems: "center",
        borderWidth: 0
      }}
    >
      {isLinked ? (
        <AppIcon
          testID="icon-check"
          name="check-small"
          iconFamily="notesnook"
          color={colors.static.black}
          size={AppFontSize.md}
        />
      ) : null}
    </Pressable>
  );
};

export const ColorTags = ({ item }: { item: Note }) => {
  const colorFeature = useIsFeatureAvailable("colors");
  const { colors } = useThemeColors();
  const colorNotes = useMenuStore((state) => state.colorNotes);
  const isTablet = useSettingStore((state) => state.deviceMode) !== "mobile";
  const updater = useRelationStore((state) => state.updater);
  const [visible, setVisible] = useState(false);
  const note = item;

  const renderItem = useCallback(
    ({ item }: { item: Color }) => (
      <ColorItem note={note} key={item.id} item={item} />
    ),
    [note]
  );

  const onPress = React.useCallback(async () => {
    if (colorFeature && !colorFeature.isAllowed) {
      ToastManager.show({
        message: colorFeature.error,
        type: "info",
        context: "local",
        actionText: strings.upgrade(),
        func: () => {
          PaywallSheet.present(colorFeature);
          ToastManager.hide();
        }
      });
      return;
    }
    useSettingStore.getState().setSheetKeyboardHandler(false);
    setVisible(true);
  }, [colorFeature]);

  return (
    <>
      <ColorPicker
        visible={visible}
        setVisible={setVisible}
        onColorAdded={async (color) => {
          await db.relations.to(note, "color").unlink();
          await db.relations.add(color, note);
          useRelationStore.getState().update();
          useMenuStore.getState().setColorNotes();
          Navigation.queueRoutesForUpdate();
          sendItemUpdateEvent(color.id, "color");
          eSendEvent(refreshNotesPage);
        }}
      />
      <View
        style={{
          flexDirection: "row"
        }}
      >
        {colorNotes?.length ? (
          <LegendList
            data={colorNotes}
            estimatedItemSize={30}
            horizontal
            extraData={updater}
            ListHeaderComponent={
              <Pressable
                style={{
                  width: Spacing.LEVEL_8,
                  height: Spacing.LEVEL_8,
                  borderRadius: 100,
                  justifyContent: "center",
                  alignItems: "center",
                  marginRight: Spacing.LEVEL_2
                }}
                type="secondary"
                onPress={onPress}
              >
                <AppIcon
                  testID="icon-plus"
                  iconFamily="notesnook"
                  name="plus"
                  color={colors.primary.accent}
                  size={AppFontSize.lg}
                />
              </Pressable>
            }
            bounces={false}
            renderItem={renderItem}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              gap: Spacing.LEVEL_2
            }}
          />
        ) : null}
      </View>
    </>
  );
};
