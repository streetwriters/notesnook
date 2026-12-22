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
import React, { useState } from "react";
import { Linking, View } from "react-native";
import { Radius, Spacing } from "../../../common/design/spacing";
import { Button } from "../../ui/button";
import { Checkbox } from "../../ui/checkbox";
import Paragraph from "../../ui/typography/paragraph";
import { presentSheet, eSendEvent } from "../../../services/event-manager";
import { eCloseSheet } from "../../../utils/events";
import { sleep } from "../../../utils/time";
import { Progress } from "../progress";
import { SheetHeader } from "../sheet-header";
import Sync from "../../../services/sync";

type ForceSyncMode = "fetch" | "send";

type ForceSyncProps = {
  mode: ForceSyncMode;
  close?: (ctx?: string) => void;
};

function ForceSync({ mode, close }: ForceSyncProps) {
  const { colors } = useThemeColors();
  const [acknowledged, setAcknowledged] = useState(true);

  const onForceSyncPress = async () => {
    if (!acknowledged) return;

    close?.();
    await sleep(300);
    Progress.present();
    Sync.run("global", true, mode, () => {
      eSendEvent(eCloseSheet);
    });
  };

  const title =
    mode === "fetch" ? strings.forcePullChanges() : strings.forcePushChanges();
  const description =
    mode === "fetch"
      ? strings.forceSyncPullSheetDesc()
      : strings.forceSyncPushSheetDesc();
  const actionText =
    mode === "fetch" ? strings.forcePullAction() : strings.forcePushAction();

  return (
    <View
      style={{
        width: "100%",
        paddingHorizontal: Spacing.LEVEL_2
      }}
    >
      <SheetHeader
        title={title}
        description={description}
        icon="warning"
        iconColor={colors.error.accent}
        iconBackground={colors.error.background}
      />

      <View
        style={{
          gap: Spacing.LEVEL_2
        }}
      >
        <Paragraph fontSize="SM" lineHeight="130%">
          {strings.forceSyncWarningShort()}
        </Paragraph>
        <View
          style={{
            gap: Spacing.LEVEL_1
          }}
        >
          <Paragraph fontSize="SM" lineHeight="100%">
            {strings.forceSyncNeedHelpContact()}
          </Paragraph>
          <Paragraph
            fontSize="SM"
            lineHeight="100%"
            fontFamily="SEMI_BOLD"
            color={colors.primary.accent}
            onPress={() => {
              Linking.openURL("mailto:support@streetwriters.co");
            }}
          >
            support@streetwriters.co
          </Paragraph>
        </View>
      </View>

      <Checkbox
        checked={acknowledged}
        title={strings.forceSyncRiskAcknowledgement()}
        fontFamily="REGULAR"
        onPress={() => setAcknowledged((value) => !value)}
        style={{
          marginTop: Spacing.LEVEL_3,
          borderWidth: 0,
          paddingHorizontal: Spacing.LEVEL_1,
          paddingVertical: Spacing.LEVEL_1
        }}
      />

      <View
        style={{
          flexDirection: "row",
          gap: Spacing.LEVEL_2,
          marginTop: Spacing.LEVEL_3
        }}
      >
        <Button
          title={strings.cancel()}
          type="plain-outline"
          width="100%"
          style={{
            flex: 1,
            borderRadius: Radius.S
          }}
          onPress={() => close?.()}
        />

        <Button
          title={actionText}
          type="destructive"
          width="100%"
          disabled={!acknowledged}
          style={{
            flex: 1,
            borderRadius: Radius.S
          }}
          onPress={onForceSyncPress}
        />
      </View>
    </View>
  );
}

ForceSync.present = (mode: ForceSyncMode) => {
  presentSheet({
    disableClosing: false,
    component: (_ref, close) => <ForceSync mode={mode} close={close} />
  });
};

export default ForceSync;
