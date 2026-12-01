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

import { Flex, Text } from "@theme-ui/components";
import { strings } from "@notesnook/intl";
import { formatDate } from "@notesnook/core";
import { useStore as useSettingStore } from "../../../stores/setting-store";

export function LastBackups() {
  const lastFullBackupTime = useSettingStore((s) => s.lastFullBackupTime);
  const lastBackupTime = useSettingStore((s) => s.lastBackupTime);
  const dateFormat = useSettingStore((s) => s.dateFormat);
  const timeFormat = useSettingStore((s) => s.timeFormat);

  const format = (time?: number) =>
    time
      ? formatDate(time, { type: "date-time", dateFormat, timeFormat })
      : strings.never();

  return (
    <Flex sx={{ flexDirection: "column", gap: "spacing2" }}>
      <Text
        variant="body"
        sx={{ fontSize: "xs", lineHeight: 1, color: "paragraph-secondary" }}
      >
        {strings.lastBackupOn(format(lastFullBackupTime), "full")}
      </Text>
      <Text
        variant="body"
        sx={{ fontSize: "xs", lineHeight: 1, color: "paragraph-secondary" }}
      >
        {strings.lastBackupOn(format(lastBackupTime), "partial")}
      </Text>
    </Flex>
  );
}
