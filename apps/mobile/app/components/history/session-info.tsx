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

import { getFormattedDate } from "@notesnook/common";
import { HistorySession } from "@notesnook/core";
import { useThemeColors } from "@notesnook/theme";
import React from "react";
import { View } from "react-native";
import { FontSizes } from "../../common/design/font";
import { Radius, Spacing } from "../../common/design/spacing";
import { getSessionTime } from "../../utils/session-time";
import AppIcon from "../ui/AppIcon";
import Paragraph from "../ui/typography/paragraph";

export const SessionInfo = ({
  session,
  iconBackground
}: {
  session: HistorySession;
  iconBackground: string;
}) => {
  const { colors } = useThemeColors();

  return (
    <>
      <View
        style={{
          padding: Spacing.LEVEL_1,
          borderRadius: Radius.XS_2,
          backgroundColor: iconBackground
        }}
      >
        <AppIcon
          name="clock"
          iconFamily="notesnook"
          size={FontSizes.MD}
          color={colors.primary.icon}
        />
      </View>
      <View style={{ flex: 1, gap: Spacing.LEVEL_1 }}>
        <Paragraph
          fontSize="MD"
          lineHeight="120%"
          fontFamily="SEMI_BOLD"
          color={colors.primary.heading}
        >
          {getFormattedDate(session.dateCreated, "date")}
        </Paragraph>
        <Paragraph
          fontSize="SM"
          lineHeight="120%"
          color={colors.primary.paragraph}
        >
          {getSessionTime(session.dateCreated, session.dateModified)}
        </Paragraph>
      </View>
    </>
  );
};
