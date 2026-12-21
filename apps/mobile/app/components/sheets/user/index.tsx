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
import { useNetInfo } from "@react-native-community/netinfo";
import React from "react";
import { ActivityIndicator, Image, Linking, View } from "react-native";
import { useSheetRef } from "react-native-actions-sheet";
import useSyncProgress from "../../../hooks/use-sync-progress";
import { presentSheet, ToastManager } from "../../../services/event-manager";
import Navigation from "../../../services/navigation";
import { SyncStatus, useUserStore } from "../../../stores/use-user-store";
import { AppFontSize } from "../../../utils/size";
import { AuthMode } from "../../auth/common";
import AppIcon from "../../ui/AppIcon";
import { Pressable } from "../../ui/pressable";
import { TimeSince } from "../../ui/time-since";
import Paragraph from "../../ui/typography/paragraph";
import Sync from "../../../services/sync";
import { Radius, Spacing } from "../../../common/design/spacing";
import { LineHeightMultipliers } from "../../../common/design/font";
import Clipboard from "@react-native-clipboard/clipboard";
import { logoutUser } from "../../../screens/settings/logout";
import { sleep } from "../../../utils/time";
import Heading from "../../ui/typography/heading";

export const UserSheet = () => {
  const ref = useSheetRef();
  const { colors } = useThemeColors();
  const [userProfile, user, syncing, lastSyncStatus, lastSynced] = useUserStore(
    (state) => [
      state.profile,
      state.user,
      state.syncing,
      state.lastSyncStatus,
      state.lastSynced
    ]
  );

  const { isInternetReachable } = useNetInfo();
  const isOffline = !isInternetReachable;
  const { progress } = useSyncProgress();
  const canShowLastSyncedTime =
    !!user &&
    !!lastSynced &&
    lastSynced !== "Never" &&
    !syncing &&
    lastSyncStatus !== SyncStatus.Failed;

  const syncSubtitle = !user
    ? strings.notLoggedIn()
    : syncing
      ? `${strings.syncing()}${progress ? ` (${progress.current})` : ""}${
          isOffline ? ` (${strings.offline()})` : ""
        }`
      : lastSyncStatus === SyncStatus.Failed
        ? `${strings.syncFailed()}${isOffline ? ` (${strings.offline()})` : ""}`
        : canShowLastSyncedTime
          ? `${strings.lastSynced()}${isOffline ? ` (${strings.offline()})` : ""}`
          : strings.never();

  const actionItems = [
    {
      key: "sync",
      icon: "user-sheet-sync",
      title: strings.syncNow(),
      subtitle: "Tap to sync your notes",
      onPress: () => {
        if (!user) return;
        Sync.run();
      },
      hidden: !user
    },
    {
      key: "settings",
      icon: "user-sheet-settings",
      title: strings.settings(),
      subtitle: strings.preferencesAndAppLock(),
      onPress: () => {
        ref.current?.hide();
        Navigation.navigate("Settings");
      }
    },
    {
      key: "support",
      icon: "user-sheet-support",
      title: strings.emailSupport(),
      subtitle: strings.responseWithin24Hours(),
      onPress: () => {
        Clipboard.setString("support@streetwriters.co");
        ToastManager.show({
          heading: strings.emailCopied(),
          type: "success",
          icon: "content-copy",
          context: "local"
        });
        setTimeout(() => {
          Linking.openURL("mailto:support@streetwriters.co").catch((e) => {
            ToastManager.show({
              message: strings.couldNotOpenEmailApp(),
              type: "error",
              context: "local"
            });
          });
        }, 1000);
      }
    },
    {
      key: "documentation",
      icon: "user-sheet-docs",
      title: strings.documentation(),
      subtitle: strings.tutorialsAndHelpCenter(),
      onPress: async () => {
        Linking.openURL("https://docs.notesnook.com");
      }
    },
    {
      key: "logout",
      icon: "user-sheet-logout",
      title: strings.logout(),
      subtitle: strings.signOutFromThisDevice(),
      onPress: async () => {
        ref.current?.hide();
        await sleep(300);
        logoutUser();
      },
      hidden: !user,
      destructive: true
    }
  ];

  return (
    <View
      style={{
        width: "100%",
        justifyContent: "center",
        backgroundColor: colors.primary.background,
        gap: Spacing.LEVEL_3
      }}
    >
      <Pressable
        type="transparent"
        disabled={!!user}
        onPress={() => {
          ref.current?.hide();
          Navigation.navigate("Auth", {
            mode: AuthMode.login
          });
        }}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "flex-start",
          gap: Spacing.LEVEL_1,
          width: "100%",
          borderRadius: 0,
          paddingHorizontal: Spacing.LEVEL_2
        }}
      >
        {user && userProfile?.profilePicture ? (
          <Image
            source={{
              uri: userProfile?.profilePicture
            }}
            style={{
              width: Spacing.LEVEL_8,
              height: Spacing.LEVEL_8,
              borderRadius: Radius.XXL
            }}
          />
        ) : (
          <View
            style={{
              width: Spacing.LEVEL_8,
              height: Spacing.LEVEL_8,
              borderRadius: Radius.XXL,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.secondary.background
            }}
          >
            <AppIcon
              name="account-outline"
              size={AppFontSize.md}
              color={colors.secondary.icon}
            />
          </View>
        )}

        <View
          style={{
            flex: 1
          }}
        >
          <View style={{ gap: Spacing.LEVEL_0_6 }}>
            <Heading
              style={{
                fontSize: AppFontSize.xl,
                lineHeight: AppFontSize.xl * LineHeightMultipliers["120%"]
              }}
              fontFamily="SEMI_BOLD"
              color={colors.primary.heading}
            >
              {user
                ? userProfile?.fullName || strings.account()
                : strings.loginMessageActionText()}
            </Heading>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: Spacing.LEVEL_0_6
              }}
            >
              <Paragraph
                style={{
                  fontSize: AppFontSize.sm,
                  lineHeight: AppFontSize.sm * LineHeightMultipliers["120%"]
                }}
                color={colors.primary.paragraph}
              >
                {canShowLastSyncedTime ? (
                  <>
                    {syncSubtitle}{" "}
                    <TimeSince
                      style={{
                        fontSize: AppFontSize.sm,
                        color: colors.primary.paragraph
                      }}
                      updateFrequency={30 * 1000}
                      time={lastSynced as number}
                    />
                  </>
                ) : (
                  syncSubtitle
                )}
              </Paragraph>
              {user ? (
                <View
                  style={{
                    width: Spacing.LEVEL_1,
                    height: Spacing.LEVEL_1,
                    borderRadius: Radius.XXL,
                    backgroundColor:
                      lastSyncStatus === SyncStatus.Failed
                        ? colors.error.accent
                        : colors.success.accent
                  }}
                />
              ) : null}
            </View>
          </View>
        </View>
        {syncing ? (
          <ActivityIndicator size="small" color={colors.primary.icon} />
        ) : null}
      </Pressable>

      <View
        style={{
          paddingHorizontal: Spacing.LEVEL_2
        }}
      >
        <View
          style={{
            borderBottomWidth: 1,
            height: 1,
            width: "100%",
            borderColor: colors.primary.separator,
            marginVertical: 0
          }}
        />
      </View>

      <View style={{ paddingHorizontal: Spacing.LEVEL_2 }}>
        {actionItems.map((item) =>
          item.hidden ? null : (
            <Pressable
              key={item.key}
              style={{
                padding: Spacing.LEVEL_2,
                borderRadius: Radius.XS,
                alignItems: "center",
                flexDirection: "row",
                justifyContent: "flex-start",
                gap: Spacing.LEVEL_1
              }}
              onPress={() => {
                item.onPress();
              }}
            >
              <View
                style={{
                  width: Spacing.LEVEL_7,
                  height: Spacing.LEVEL_7,
                  borderRadius: Radius.XS,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.secondary.background
                }}
              >
                <AppIcon
                  color={
                    item.destructive ? colors.error.icon : colors.primary.icon
                  }
                  iconFamily="notesnook"
                  name={item.icon}
                  size={AppFontSize.md}
                />
              </View>

              <View style={{ flex: 1, gap: Spacing.LEVEL_0_6 }}>
                <Heading
                  style={{
                    fontSize: AppFontSize.sm,
                    lineHeight: AppFontSize.sm * LineHeightMultipliers["120%"]
                  }}
                  fontFamily="MEDIUM"
                  color={colors.primary.heading}
                >
                  {item.title}
                </Heading>
                {item.subtitle ? (
                  <Paragraph
                    style={{
                      fontSize: AppFontSize.xs,
                      lineHeight: AppFontSize.xs * LineHeightMultipliers["120%"]
                    }}
                    color={colors.primary.paragraph}
                  >
                    {item.subtitle}
                  </Paragraph>
                ) : null}
              </View>
            </Pressable>
          )
        )}
      </View>
    </View>
  );
};

UserSheet.present = () => {
  presentSheet({
    component: <UserSheet />
  });
};
