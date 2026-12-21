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
import {
  BACKUP_CRON_EXPRESSIONS,
  FULL_BACKUP_CRON_EXPRESSIONS
} from "../../../common/notices";
import { CronosExpression } from "cronosjs";

function getNextBackupTime(
  offset: number,
  type: "full" | "partial"
): number | undefined {
  if (offset === 0) return undefined;
  try {
    const cronString =
      type === "full"
        ? FULL_BACKUP_CRON_EXPRESSIONS[
            offset as keyof typeof FULL_BACKUP_CRON_EXPRESSIONS
          ]
        : BACKUP_CRON_EXPRESSIONS[
            offset as keyof typeof BACKUP_CRON_EXPRESSIONS
          ];

    if (!cronString) return undefined;

    const expr = CronosExpression.parse(cronString);
    const nextDate = expr.nextDate(new Date());
    return nextDate ? nextDate.getTime() : undefined;
  } catch (e) {
    return undefined;
  }
}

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
        sx={{ fontSize: "body", lineHeight: 1, color: "paragraph-secondary" }}
      >
        {strings.lastBackupOn(format(lastFullBackupTime), "full")}
      </Text>
      <Text
        variant="body"
        sx={{ fontSize: "body", lineHeight: 1, color: "paragraph-secondary" }}
      >
        {strings.lastBackupOn(format(lastBackupTime), "partial")}
      </Text>
    </Flex>
  );
}

function NextBackup({ type }: { type: "full" | "partial" }) {
  const offset = useSettingStore((s) =>
    type === "full" ? s.fullBackupReminderOffset : s.backupReminderOffset
  );
  const dateFormat = useSettingStore((s) => s.dateFormat);
  const timeFormat = useSettingStore((s) => s.timeFormat);

  const next = getNextBackupTime(offset, type);
  if (!next) return null;

  return (
    <Text
      variant="body"
      sx={{ fontSize: "body", lineHeight: 1, color: "paragraph-secondary" }}
    >
      {strings.nextBackupOn(
        formatDate(next, { type: "date-time", dateFormat, timeFormat }),
        type
      )}
    </Text>
  );
}

export function NextPartialBackup() {
  return <NextBackup type="partial" />;
}

export function NextFullBackup() {
  return <NextBackup type="full" />;
}
