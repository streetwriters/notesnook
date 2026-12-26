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

import { Radius, Spacing } from "../../../common/design/spacing";
import React, { useEffect } from "react";
import { View } from "react-native";
import useSyncProgress from "../../../hooks/use-sync-progress";
import { eSendEvent, presentSheet } from "../../../services/event-manager";
import { useUserStore } from "../../../stores/use-user-store";
import { eCloseSheet } from "../../../utils/events";
import { useThemeColors } from "@notesnook/theme";
import AppIcon from "../../ui/AppIcon";
import { ProgressBarComponent } from "../../ui/svg/lazy";
import Heading from "../../ui/typography/heading";
import Paragraph from "../../ui/typography/paragraph";
import { strings } from "@notesnook/intl";
export const Progress = () => {
  const { colors } = useThemeColors();
  const { progress } = useSyncProgress();

  useEffect(
    () =>
      useUserStore.subscribe((state, prev) => {
        if (prev.syncing && !state.syncing)
          eSendEvent(eCloseSheet, "sync_progress");
      }),
    []
  );

  return (
    <View
      style={{
        width: "100%",
        alignItems: "center",
        paddingHorizontal: Spacing.LEVEL_2,
        paddingBottom: Spacing.LEVEL_1,
        gap: Spacing.LEVEL_3
      }}
    >
      <View
        style={{
          alignItems: "center",
          gap: Spacing.LEVEL_2
        }}
      >
        <View
          style={{
            padding: Spacing.LEVEL_1_10,
            borderRadius: Radius.S_2,
            backgroundColor: colors.selected.background
          }}
        >
          <AppIcon
            name="arrow-clockwise"
            iconFamily="notesnook"
            size={20}
            color={colors.primary.accent}
          />
        </View>

        <View
          style={{
            alignItems: "center",
            gap: Spacing.LEVEL_1
          }}
        >
          <Heading fontSize="LG" style={{ textAlign: "center" }}>
            {strings.syncingHeading()}
          </Heading>
          <Paragraph
            fontSize="SM"
            lineHeight="120%"
            style={{ textAlign: "center" }}
          >
            {strings.syncingDesc()}
          </Paragraph>
        </View>
      </View>

      <View style={{ width: "100%" }}>
        <ProgressBarComponent
          height={6}
          width={null}
          borderRadius={3}
          animated={true}
          useNativeDriver
          indeterminate
          unfilledColor={colors.secondary.background}
          color={colors.primary.accent}
          borderWidth={0}
        />
      </View>

      {progress ? (
        <Paragraph
          fontSize="SM"
          lineHeight="100%"
          color={colors.secondary.paragraph}
        >
          {strings.networkProgress(progress.type)} {progress.current}
        </Paragraph>
      ) : null}
    </View>
  );
};

Progress.present = () => {
  presentSheet({
    component: <Progress />,
    disableClosing: true,
    context: "sync_progress"
  });
};
