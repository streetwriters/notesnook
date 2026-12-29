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
import { useMessageStore } from "../../../stores/use-message-store";
import { RouteParams } from "../../../stores/use-navigation-store";
import { Announcement } from "../../announcements/announcement";
import { Card } from "../../list/card";
import { ConflictBanner, useConflictCount } from "../../list/conflict-banner";

export type ListHeaderProps = {
  noAnnouncement?: boolean;
  color?: string;
  messageCard?: boolean;
  screen?: keyof RouteParams;
  shouldShow?: boolean;
};

export const Header = React.memo(
  ({
    messageCard = true,
    color,
    shouldShow = false,
    noAnnouncement,
    screen
  }: ListHeaderProps) => {
    const { colors } = useThemeColors();
    const announcements = useMessageStore((state) => state.announcements);
    const conflictCount = useConflictCount();
    const showConflictBanner = screen === "Notes" && conflictCount > 0;

    return (
      <>
        {showConflictBanner ? <ConflictBanner /> : null}
        {announcements.length !== 0 && !noAnnouncement ? (
          <Announcement />
        ) : (screen as any) === "Search" ? null : !shouldShow ? (
          <>
            {messageCard && !showConflictBanner ? (
              <Card color={color || colors.primary.accent} />
            ) : null}
          </>
        ) : null}
      </>
    );
  }
);

Header.displayName = "Header";
