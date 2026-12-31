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
import {
  NavigationProp,
  StackActions,
  useNavigation
} from "@react-navigation/native";
import React from "react";
import { View } from "react-native";
import { Radius, Spacing } from "../../../common/design/spacing";
import AppIcon from "../../../components/ui/AppIcon";
import { Pressable } from "../../../components/ui/pressable";
import Heading from "../../../components/ui/typography/heading";
import Paragraph from "../../../components/ui/typography/paragraph";
import { useUserStore } from "../../../stores/use-user-store";
import { getObfuscatedEmail } from "../../../utils/functions";
import { RouteParams } from "../types";
import { ProfileAvatar } from "./profile-avatar";

export const AccountCard = () => {
  const { colors } = useThemeColors();
  const [user, profile] = useUserStore((state) => [state.user, state.profile]);
  const navigation = useNavigation<NavigationProp<RouteParams>>();

  const email = user?.email ? getObfuscatedEmail(user.email) : "";

  return (
    <View
      style={{
        paddingHorizontal: Spacing.LEVEL_3,
        marginBottom: Spacing.LEVEL_3
      }}
    >
      <Pressable
        type="transparent"
        onPress={() => {
          navigation.dispatch(
            StackActions.push("SettingsGroup", {
              id: "edit-profile",
              type: "screen",
              name: strings.editProfile(),
              component: "edit-profile"
            })
          );
        }}
        style={{
          flexDirection: "row",
          justifyContent: "flex-start",
          gap: Spacing.LEVEL_1,
          padding: Spacing.LEVEL_2,
          borderWidth: 0,
          borderRadius: Radius.S,
          backgroundColor: colors.selected.background
        }}
      >
        <ProfileAvatar
          size={50}
          uri={profile?.profilePicture}
          badgeStyle={{ right: -2, bottom: -2 }}
        />

        <View
          style={{
            flex: 1,
            gap: Spacing.LEVEL_0_6
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: Spacing.LEVEL_1
            }}
          >
            <Heading fontSize="XL" numberOfLines={1} style={{ flexShrink: 1 }}>
              {profile?.fullName || strings.setYourName()}
            </Heading>
            <AppIcon
              name="mode-edit"
              iconFamily="notesnook"
              size={16}
              color={colors.primary.icon}
            />
          </View>

          {email ? (
            <Paragraph fontSize="SM" lineHeight="100%">
              {email}
            </Paragraph>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
};

export default AccountCard;
