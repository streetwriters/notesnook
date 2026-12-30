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
import React from "react";
import { Image, View } from "react-native";
import { NOTESNOOK_LOGO_SVG } from "../../assets/images/assets";
import { useUserStore } from "../../stores/use-user-store";
import { AppFontSize } from "../../utils/size";
import { UserSheet } from "../sheets/user";
import AppIcon from "../ui/AppIcon";
import { IconButton, IconButtonProps } from "../ui/icon-button";
import { Pressable } from "../ui/pressable";
import { SvgView } from "../ui/svg";
import Heading from "../ui/typography/heading";
import { useSideBarDraggingStore } from "./dragging-store";
import SyncStatusButton from "./sync-status-button";
import { Spacing } from "../../common/design/spacing";

const SettingsIcon = () => {
  const { colors } = useThemeColors();
  const user = useUserStore((state) => state.user);
  const userProfile = useUserStore((state) => state.profile);

  return (
    <Pressable
      onPress={() => {
        if (useSideBarDraggingStore.getState().dragging) return;
        UserSheet.present();
      }}
      testID="sidemenu-settings-icon"
      style={{
        width: Spacing.LEVEL_7,
        height: Spacing.LEVEL_7,
        borderRadius: 100,
        overflow: "hidden",
        borderWidth: userProfile?.profilePicture ? 0 : 1,
        borderColor: colors.primary.border
      }}
    >
      {userProfile?.profilePicture ? (
        <Image
          source={{
            uri: userProfile?.profilePicture
          }}
          style={{
            width: "100%",
            height: "100%"
          }}
        />
      ) : (
        <AppIcon
          name={user ? "user" : "user-sheet-settings"}
          iconFamily="notesnook"
          color={colors.primary.icon}
          size={16}
        />
      )}
    </Pressable>
  );
};

export const SideMenuHeader = (props: { rightButtons?: IconButtonProps[] }) => {
  const { colors, isDark } = useThemeColors();
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingHorizontal: Spacing.LEVEL_2
      }}
    >
      <View
        style={{
          flexDirection: "row",
          gap: Spacing.LEVEL_1,
          alignItems: "center"
        }}
      >
        <View
          style={{
            width: 26,
            height: 26,
            overflow: "hidden"
          }}
        >
          <SvgView width={26} height={26} src={NOTESNOOK_LOGO_SVG} />
        </View>

        <Heading lineHeight="120%" fontSize="XL">
          Notesnook
        </Heading>
      </View>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: Spacing.LEVEL_1
        }}
      >
        {props.rightButtons?.map((button, index) => (
          <IconButton
            key={index}
            {...button}
            style={{
              width: Spacing.LEVEL_6,
              height: Spacing.LEVEL_6
            }}
            color={colors.primary.icon}
            size={AppFontSize.lg}
          />
        ))}
        <SyncStatusButton />
        <SettingsIcon />
      </View>
    </View>
  );
};
