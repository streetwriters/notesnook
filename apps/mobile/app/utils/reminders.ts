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

import { getUpcomingReminderTime, Reminder } from "@notesnook/core";
import { DatabaseLogger, db } from "../common/database";
import { ToastManager } from "../services/event-manager";
import Navigation from "../services/navigation";
import Notifications, {
  RECENTLY_PASSED_WINDOW
} from "../services/notifications";
import { useRelationStore } from "../stores/use-relation-store";

const togglingReminders = new Set<string>();

export async function toggleReminderCompleted(reminder: Reminder) {
  if (reminder.mode === "permanent") return;
  if (togglingReminders.has(reminder.id)) return;
  togglingReminders.add(reminder.id);
  try {
    const current = (await db.reminders.reminder(reminder.id)) ?? reminder;
    if (current.completedAt) {
      await db.reminders.markUncomplete(reminder.id);
    } else {
      // Complete the occurrence that just fired (within the recently passed
      // window), else the next upcoming one.
      await db.reminders.markComplete(
        reminder.id,
        current.mode === "repeat"
          ? Math.max(
              getUpcomingReminderTime(current, current.date - 1),
              getUpcomingReminderTime(
                current,
                Date.now() - RECENTLY_PASSED_WINDOW
              )
            )
          : undefined
      );
    }
    Notifications.scheduleNotification(
      await db.reminders.reminder(reminder.id)
    );
    useRelationStore.getState().update();
    Navigation.queueRoutesForUpdate();
  } catch (e) {
    DatabaseLogger.error(e);
    ToastManager.error(e as Error);
  } finally {
    togglingReminders.delete(reminder.id);
  }
}

export async function toggleReminderDisabled(reminder: Reminder) {
  try {
    await db.reminders.add({
      id: reminder.id,
      disabled: !reminder.disabled
    });
    Notifications.scheduleNotification(
      await db.reminders.reminder(reminder.id)
    );
    useRelationStore.getState().update();
    Navigation.queueRoutesForUpdate();
  } catch (e) {
    DatabaseLogger.error(e);
    ToastManager.error(e as Error);
  }
}
