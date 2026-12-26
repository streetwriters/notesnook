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

import { getFormattedDate, getFormattedReminderTime } from "@notesnook/common";
import {
  getUpcomingReminderTime,
  isReminderActive,
  Reminder
} from "@notesnook/core";
import { strings } from "@notesnook/intl";
import notifee, {
  AndroidStyle,
  AuthorizationStatus,
  DisplayedNotification,
  Event,
  EventType,
  RepeatFrequency,
  TimestampTrigger,
  Trigger,
  TriggerNotification,
  TriggerType
} from "@notifee/react-native";
import NetInfo from "@react-native-community/netinfo";
import dayjs from "dayjs";
import { encodeNonAsciiHTML } from "entities";
import { AppState, Platform } from "react-native";
import { db, setupDatabase } from "../common/database";
import { MMKV } from "../common/database/mmkv";
import { presentDialog } from "../components/dialog/functions";
import { useTabStore } from "../screens/editor/tiptap/use-tab-store";
import { editorState } from "../screens/editor/tiptap/utils";
import { useRelationStore } from "../stores/use-relation-store";
import { useReminderStore } from "../stores/use-reminder-store";
import { useSettingStore } from "../stores/use-setting-store";
import { useUserStore } from "../stores/use-user-store";
import { eCloseSimpleDialog, eOnLoadNote } from "../utils/events";
import { fluidTabsRef } from "../utils/global-refs";
import { convertNoteToText } from "../utils/note-to-text";
import { NotesnookModule } from "../utils/notesnook-module";
import { sleep } from "../utils/time";
import { DDS } from "./device-detection";
import { eSendEvent } from "./event-manager";
import Navigation from "./navigation";
import SettingsService from "./settings";

let pinned: DisplayedNotification[] = [];

const IOS_ONE_TIME_TRIGGERS = 14;

function getOneTimeTriggers(reminder: Reminder) {
  const triggers: (TimestampTrigger & { id: string })[] = [];
  let timestamp = getUpcomingReminderTime(reminder);
  for (let i = 0; i < IOS_ONE_TIME_TRIGGERS; i++) {
    triggers.push({
      timestamp,
      type: TriggerType.TIMESTAMP,
      id: `${reminder.id}_once${i}`
    });
    timestamp = getUpcomingReminderTime(reminder, timestamp);
  }
  return triggers;
}

function firesBeforeStartDate(reminder: Reminder) {
  if (reminder.date <= Date.now()) return false;
  const start = dayjs(reminder.date);
  const past = start.subtract(start.year() - dayjs().year() + 1, "year");
  return (
    getUpcomingReminderTime({ ...reminder, date: past.valueOf() }) <
    reminder.date
  );
}

export function textToHTML(src: string) {
  return src
    .split(/[\r\n]/)
    .map((line) =>
      line
        ? `<p data-spacing="single">${encodeLine(line)}</p>`
        : `<p data-spacing="single"></p>`
    )
    .join("");
}

function encodeLine(line: string) {
  line = encodeNonAsciiHTML(line);
  line = line.replace(/(^ +)|( {2,})/g, (sub, ...args) => {
    const [starting, inline] = args;
    if (starting) return "&nbsp;".repeat(starting.length);
    if (inline) return "&nbsp;".repeat(inline.length);
    return sub;
  });
  return line;
}

async function initDatabase() {
  if (!db.isInitialized) {
    await setupDatabase();
    await db.init();
  }
}

const onEvent = async ({ type, detail }: Event) => {
  await initDatabase();
  const { notification, pressAction, input } = detail;
  if (
    type === EventType.DISMISSED &&
    Platform.OS === "android" &&
    notification?.id === "notesnook_note_input" &&
    SettingsService.getProperty("notifNotes")
  ) {
    pinQuickNote();
  }

  if (type === EventType.DELIVERED && Platform.OS === "android") {
    if (notification?.id) {
      const reminder = await db.reminders?.reminder(
        notification?.id?.split("_")[0]
      );

      if (
        reminder &&
        (reminder.recurringMode === "month" ||
          reminder?.recurringMode === "year")
      ) {
        await scheduleNotification(reminder);
      }
    }
    updateRemindersForWidget();
    return;
  }
  if (type === EventType.PRESS) {
    notifee.decrementBadgeCount();
    if (notification?.data?.type === "quickNote") return;
    if (notification?.data?.type === "reminder" && notification?.id) {
      const reminder = await db.reminders?.reminder(
        notification.id?.split("_")[0]
      );
      if (!reminder) return;
      await sleep(1000);
      const ReminderNotify =
        require("../components/sheets/reminder-notify").default;
      ReminderNotify.present(reminder);
      useRelationStore.getState().update();
      return;
    }
    editorState().movedAway = false;
    const noteId = notification?.id;

    loadNote(noteId as string, true);
  }

  if (type === EventType.ACTION_PRESS) {
    notifee.decrementBadgeCount();
    switch (pressAction?.id) {
      case "REMINDER_SNOOZE": {
        if (!notification?.id) break;
        const reminder = await db.reminders?.reminder(
          notification?.id?.split("_")[0]
        );
        if (!reminder) break;

        const reminderTime = parseInt(
          SettingsService.get().defaultSnoozeTime || "5"
        );
        await db.reminders?.add({
          ...reminder,
          snoozeUntil: Date.now() + reminderTime * 60000
        });
        await Notifications.scheduleNotification(
          await db.reminders?.reminder(reminder?.id)
        );
        useRelationStore.getState().update();
        useReminderStore.getState().refresh();
        updateRemindersForWidget();
        break;
      }
      case "REMINDER_DISABLE": {
        if (!notification?.id) break;
        const reminder = await db.reminders?.reminder(
          notification?.id?.split("_")[0]
        );
        await db.reminders?.add({
          ...reminder,
          disabled: true
        });
        if (!reminder?.id) break;
        await Notifications.scheduleNotification(
          await db.reminders?.reminder(reminder?.id)
        );
        useRelationStore.getState().update();
        useReminderStore.getState().refresh();
        updateRemindersForWidget();
        break;
      }
      case strings.unpin(): {
        if (!notification?.id) break;
        remove(notification?.id as string);
        const reminder = await db.reminders?.reminder(
          notification?.id?.split("_")[0]
        );
        if (reminder) {
          await db.reminders?.add({
            ...reminder,
            disabled: true
          });
          useRelationStore.getState().update();
          useReminderStore.getState().refresh();
        }
        break;
      }

      case strings.hide():
        unpinQuickNote();
        break;
      case "ReplyInput": {
        displayNotification({
          title: strings.quickNoteTitle(),
          message: strings.quickNoteContent(),
          ongoing: true,
          actions: ["ReplyInput", strings.hide()],
          id: "notesnook_note_input",
          reply_button_text: strings.takeNote(),
          reply_placeholder_text: strings.quickNotePlaceholder()
        });

        const id = await db.notes?.add({
          content: {
            type: "tiptap",
            data: textToHTML(input as string)
          }
        });

        const defaultNotebook = db.settings?.getDefaultNotebook();

        if (defaultNotebook) {
          await db.notes?.addToNotebook(defaultNotebook, id);
        }

        const status = await NetInfo.fetch();
        if (status.isInternetReachable) {
          try {
            if (!globalThis["IS_MAIN_APP_RUNNING" as never]) {
              await db.sync({ type: "send", force: false });
            }
          } catch (e) {
            /* empty */
          }
        }
        Navigation.queueRoutesForUpdate();
        break;
      }
    }
  }
};

type ReminderWithFormattedTime = Reminder & {
  formattedTime?: string;
  triggerDate?: number;
  formattedTimeOfDay?: string;
  formattedDateTime?: string;
};

export const RECENTLY_PASSED_WINDOW = 3 * 60 * 60 * 1000;

async function updateRemindersForWidget() {
  if (Platform.OS === "ios") return;
  const reminders: ReminderWithFormattedTime[] = await db.reminders?.all.items(
    undefined,
    {
      sortBy: "dueDate",
      sortDirection: "asc"
    }
  );
  const widgetReminders = [];
  if (!reminders) return;
  for (const reminder of reminders) {
    const triggerDate =
      reminder.snoozeUntil && reminder.snoozeUntil > Date.now()
        ? reminder.snoozeUntil
        : reminder.mode === "repeat"
          ? getUpcomingReminderTime(reminder)
          : reminder.date;

    const recentlyPassed =
      reminder.mode === "once" &&
      !reminder.disabled &&
      !reminder.completedAt &&
      triggerDate > Date.now() - RECENTLY_PASSED_WINDOW;

    if (!isReminderActive(reminder) && !recentlyPassed) continue;

    reminder.triggerDate = triggerDate;
    reminder.formattedTimeOfDay = getFormattedDate(triggerDate, "time");
    reminder.formattedDateTime = getFormattedDate(triggerDate, "date-time");
    reminder.formattedTime = getFormattedReminderTime(reminder);
    widgetReminders.push(reminder);
  }
  NotesnookModule.setString(
    "appPreview",
    "remindersList",
    JSON.stringify(widgetReminders)
  );
  NotesnookModule.updateReminderWidget();
}

async function setupIOSCategories() {
  try {
    if (Platform.OS === "ios") {
      const categories = await notifee.getNotificationCategories();
      const reminderTime = SettingsService.get().defaultSnoozeTime;
      if (categories.findIndex((c) => c.id === "REMINDER") === -1) {
        await notifee.setNotificationCategories([
          {
            id: "REMINDER",
            actions: [
              {
                id: "REMINDER_SNOOZE",
                foreground: false,
                title: strings.remindInMin(reminderTime || 5),
                authenticationRequired: false
              }
            ]
          },
          {
            id: "REMINDER_RECURRING",
            actions: [
              {
                id: "REMINDER_SNOOZE",
                foreground: false,
                title: strings.remindInMin(reminderTime || 5),
                authenticationRequired: false
              },
              {
                id: "REMINDER_DISABLE",
                foreground: false,
                title: strings.disable(),
                authenticationRequired: false
              }
            ]
          }
        ]);
      }
    }
  } catch (e) {
    /* empty */
  }
}

async function scheduleNotification(
  reminder: Reminder | undefined,
  payload?: string
) {
  if (!reminder) return;
  if (!useSettingStore.getState().settings.reminderNotifications) return;

  try {
    const { title, description, priority } = reminder;
    await clearAllPendingTriggersForId(reminder.id);
    if (reminder.disabled || reminder.completedAt) {
      remove(reminder.id);
      updateRemindersForWidget();
      return;
    }
    const triggers = await getTriggers(reminder);
    if (reminder.mode === "permanent") {
      const notifications = await get();
      const pinned = notifications.findIndex((i) => i.id === reminder.id) > -1;
      if (!pinned) {
        displayNotification({
          id: reminder.id,
          title: title,
          message: description || "",
          ongoing: true,
          // subtitle: description || "",
          actions: [strings.unpin()]
        });
      }
      return;
    }
    await setupIOSCategories();
    if (!triggers) return;
    for (const trigger of triggers) {
      if (
        (trigger as TimestampTrigger).timestamp < Date.now() &&
        reminder.mode === "once"
      )
        continue;
      const iosProperties: { [name: string]: any } = {};
      const notificationSound = SettingsService.get().notificationSound;
      if (priority === "urgent") {
        iosProperties["sound"] = notificationSound?.url || "default";
      }

      const reminderTime = SettingsService.get().defaultSnoozeTime;
      const androidActions = [
        {
          title: strings.remindInMin(reminderTime || 5),
          pressAction: {
            id: "REMINDER_SNOOZE"
          }
        }
      ];
      if (reminder.mode === "repeat") {
        androidActions.push({
          title: strings.disable(),
          pressAction: {
            id: "REMINDER_DISABLE"
          }
        });
      }

      await notifee.createTriggerNotification(
        {
          id: trigger.id,
          title: !title ? undefined : title,
          body: !description ? undefined : description,
          data: {
            type: "reminder",
            payload: payload || "",
            dateModified: reminder.dateModified + ""
          },
          // subtitle: !description ? undefined : description,
          android: {
            channelId: await getChannelId(priority),
            smallIcon: "ic_stat_name",
            pressAction: {
              id: "default",
              mainComponent: "notesnook"
            },
            badgeCount: 1,
            actions: androidActions,
            sound: notificationSound?.url,
            style: !description
              ? undefined
              : {
                  type: AndroidStyle.BIGTEXT,
                  text: description
                }
          },
          ios: {
            interruptionLevel: "active",
            criticalVolume: 1.0,
            badgeCount: 1,
            critical:
              reminder.priority === "silent" || reminder.priority === "urgent"
                ? false
                : true,
            categoryId:
              reminder.mode === "repeat" ? "REMINDER_RECURRING" : "REMINDER",
            ...iosProperties
          }
        },
        trigger
      );
    }
    updateRemindersForWidget();
  } catch (e) {
    /* empty */
  }
}

async function loadNote(id: string, jump: boolean) {
  if (!id || id === "notesnook_note_input") return;
  editorState().initialLoadCalled = true;
  const note = await db.notes.note(id);
  if (!note) return;
  if (!DDS.isTab && jump) {
    fluidTabsRef.current?.goToPage("editor");
  }

  const tab = useTabStore.getState().getTabForNote(id);
  if (useTabStore.getState().currentTab !== tab) {
    setTimeout(() => {
      eSendEvent(eOnLoadNote, {
        item: note
      });
    }, 300);
  }
}

async function getChannelId(id: "silent" | "vibrate" | "urgent" | "default") {
  const notificationSound = SettingsService.get().notificationSound;
  switch (id) {
    case "default":
      return await notifee.createChannel({
        id: "com.streetwriters.notesnook",
        name: "Default",
        vibration: false
      });
    case "silent":
      return await notifee.createChannel({
        id: "com.streetwriters.notesnook.silent",
        name: "Silent",
        vibration: false
      });
    case "vibrate":
      return await notifee.createChannel({
        id: "com.streetwriters.notesnook.silent",
        name: "Vibrate",
        vibration: true
      });
    case "urgent":
      return await notifee.createChannel({
        id: "com.streetwriters.notesnook.urgent",
        name: "Urgent",
        description:
          "This channel is used to show notifications with sound & vibration.",
        vibration: true,
        sound: notificationSound?.url || "default",
        bypassDnd: true
      });
  }
}

async function displayNotification({
  title,
  message,
  subtitle,
  bigText,
  actions = [],
  ongoing,
  reply_placeholder_text,
  reply_button_text,
  id,
  channelId = "default"
}: {
  title?: string;
  message: string;
  subtitle?: string;
  bigText?: string;
  actions?: Array<string>;
  ongoing?: boolean;
  reply_placeholder_text?: string;
  reply_button_text?: string;
  id?: string;
  channelId?: "silent" | "vibrate" | "urgent" | "default";
}) {
  useUserStore.setState({
    disableAppLockRequests: true
  });
  const permission = await checkAndRequestPermissions();
  useUserStore.setState({
    disableAppLockRequests: false
  });

  if (!permission) return;

  try {
    await notifee.displayNotification({
      id: id,
      title: title,
      body: message,
      subtitle: subtitle,
      data: {
        type: reply_placeholder_text ? "quickNote" : "pinnedNote"
      },
      android: {
        ongoing: ongoing,
        smallIcon: "ic_stat_name",
        localOnly: true,
        channelId: await getChannelId(channelId),
        autoCancel: false,
        pressAction: {
          id: "default",
          mainComponent: "notesnook"
        },
        actions: actions?.map((action) => ({
          pressAction: {
            id: action
          },
          title:
            action === "ReplyInput" ? (reply_button_text as string) : action,
          input:
            action !== "ReplyInput"
              ? undefined
              : {
                  placeholder: reply_placeholder_text,
                  allowFreeFormInput: true
                }
        })),
        style: !bigText
          ? undefined
          : {
              type: AndroidStyle.BIGTEXT,
              text: bigText
            }
      }
    });
  } catch (e) {
    /* empty */
  }
}

function openSettingsDialog(context = "global") {
  return new Promise<boolean>((resolve) => {
    presentDialog({
      title: strings.notificationsDisabled(),
      paragraph: strings.notificationsDisabledDesc(),
      positiveText: Platform.OS === "ios" ? undefined : strings.openSettings(),
      negativeText: Platform.OS === "ios" ? strings.close() : strings.cancel(),
      positivePress:
        Platform.OS === "ios"
          ? undefined
          : async () => {
              resolve(true);
            },
      onClose: () => {
        resolve(false);
      },
      context: context
    });
  });
}

function waitForAppFocusAfterSettings(timeoutMs = 120000): Promise<void> {
  return new Promise((resolve) => {
    let didLeaveApp = AppState.currentState !== "active";
    const timeout = setTimeout(() => {
      subscription.remove();
      resolve();
    }, timeoutMs);

    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        didLeaveApp = true;
        return;
      }

      if (didLeaveApp && state === "active") {
        clearTimeout(timeout);
        subscription.remove();
        resolve();
      }
    });
  });
}

async function hasPermission(): Promise<boolean> {
  const permissionStatus = await notifee.getNotificationSettings();
  if (Platform.OS === "android") {
    return (
      permissionStatus.authorizationStatus === AuthorizationStatus.AUTHORIZED &&
      permissionStatus.android.alarm === 1
    );
  }
  return (
    permissionStatus.authorizationStatus === AuthorizationStatus.AUTHORIZED
  );
}

async function checkAndRequestPermissions(
  promptUser?: boolean
): Promise<boolean> {
  let permissionStatus = await notifee.getNotificationSettings();
  if (Platform.OS === "android") {
    if (await hasPermission()) {
      return true;
    }

    if (permissionStatus.authorizationStatus === AuthorizationStatus.DENIED) {
      permissionStatus = await notifee.requestPermission();
    }

    // Wait for user to return from exact alarm settings
    if (permissionStatus.android.alarm !== 1) {
      try {
        const waitForAppFocus = waitForAppFocusAfterSettings();
        await notifee.openAlarmPermissionSettings();
        await waitForAppFocus;
      } catch (err) {
        /* empty */
      }
    }
    permissionStatus = await notifee.getNotificationSettings();

    const authorized =
      permissionStatus.authorizationStatus === AuthorizationStatus.AUTHORIZED &&
      permissionStatus.android.alarm === 1;

    if (authorized) {
      return true;
    }

    if (promptUser) {
      const openSettings = await openSettingsDialog("global");
      if (openSettings) {
        try {
          const waitForAppFocus = waitForAppFocusAfterSettings();
          await notifee.openNotificationSettings();
          await waitForAppFocus;
        } catch (err) {
          /* empty */
        }
        permissionStatus = await notifee.getNotificationSettings();
        const finalAuthorized =
          permissionStatus.authorizationStatus ===
            AuthorizationStatus.AUTHORIZED &&
          permissionStatus.android.alarm === 1;
        if (finalAuthorized) {
          eSendEvent(eCloseSimpleDialog);
          return true;
        }
      }
      return false;
    }
    return false;
  }

  // iOS
  permissionStatus = await notifee.requestPermission();
  if (permissionStatus.authorizationStatus === AuthorizationStatus.AUTHORIZED) {
    return true;
  }
  if (promptUser) {
    await openSettingsDialog("global");
  }
  return false;
}
async function getTriggers(
  reminder: Reminder
): Promise<(Trigger & { id: string })[] | undefined> {
  const { date, recurringMode, selectedDays, mode, snoozeUntil } = reminder;
  const triggers: (Trigger & { id: string })[] = [];

  if (snoozeUntil && snoozeUntil > Date.now()) {
    triggers.push({
      timestamp: snoozeUntil as number,
      type: TriggerType.TIMESTAMP,
      id: reminder.id + "_snz",
      alarmManager: {
        allowWhileIdle: true
      }
    });
  }
  const relativeTime = dayjs(date);
  const from = dayjs(Math.max(Date.now(), date));
  switch (mode) {
    case "once":
      if (date < Date.now()) break;
      triggers.push({
        timestamp: date as number,
        type: TriggerType.TIMESTAMP,
        id: reminder.id,
        alarmManager: {
          allowWhileIdle: true
        }
      });
      break;
    case "permanent":
      return undefined;
    case "repeat": {
      if (Platform.OS === "ios" && firesBeforeStartDate(reminder)) {
        triggers.push(...getOneTimeTriggers(reminder));
        break;
      }
      switch (recurringMode) {
        case "day": {
          let timestamp = from
            .hour(relativeTime.hour())
            .minute(relativeTime.minute());
          if (timestamp.isBefore(from)) {
            do {
              timestamp = timestamp.add(1, "day");
              timestamp.second(0);
            } while (timestamp.isBefore(from));
          }
          triggers.push({
            timestamp: timestamp.valueOf() as number,
            type: TriggerType.TIMESTAMP,
            repeatFrequency: RepeatFrequency.DAILY,
            id: reminder.id,
            alarmManager: {
              allowWhileIdle: true
            }
          });

          break;
        }

        case "week":
          if (!selectedDays) break;
          if (selectedDays.length === 7) {
            triggers.push({
              timestamp: getUpcomingReminderTime(reminder),
              type: TriggerType.TIMESTAMP,
              repeatFrequency: RepeatFrequency.DAILY,
              id: reminder.id,
              alarmManager: {
                allowWhileIdle: true
              }
            });
            break;
          }

          for (const day of selectedDays) {
            let timestamp = from
              .day(day)
              .hour(relativeTime.hour())
              .minute(relativeTime.minute());

            if (timestamp.isBefore(from)) {
              do {
                timestamp = timestamp.add(1, "week");
              } while (timestamp.isBefore(from));
            }

            triggers.push({
              timestamp: timestamp.toDate().getTime() as number,
              type: TriggerType.TIMESTAMP,
              repeatFrequency: RepeatFrequency.WEEKLY,
              id: `${reminder.id}_${day}`,
              alarmManager: {
                allowWhileIdle: true
              }
            });
          }

          break;
        case "month":
          if (!selectedDays) break;
          if (selectedDays.length === 31) {
            triggers.push({
              timestamp: getUpcomingReminderTime(reminder),
              type: TriggerType.TIMESTAMP,
              repeatFrequency: RepeatFrequency.DAILY,
              id: reminder.id,
              alarmManager: {
                allowWhileIdle: true
              }
            });
            break;
          }
          if (Platform.OS === "ios") {
            const lastDays = selectedDays.filter((day) => day > 28);
            if (lastDays.length > 0) {
              triggers.push(
                ...getOneTimeTriggers({
                  ...reminder,
                  selectedDays: lastDays
                }).filter(
                  (trigger) =>
                    !selectedDays.includes(28) ||
                    dayjs(trigger.timestamp).date() !== 28
                )
              );
            }
            for (const day of selectedDays) {
              if (day > 28) continue;
              let timestamp = from
                .date(day)
                .hour(relativeTime.hour())
                .minute(relativeTime.minute());

              if (timestamp.isBefore(from)) {
                do {
                  timestamp = timestamp.add(1, "month");
                } while (timestamp.isBefore(from));
              }
              triggers.push({
                timestamp: timestamp.toDate().getTime() as number,
                type: TriggerType.TIMESTAMP,
                repeatFrequency: RepeatFrequency.MONTHLY,
                id: `${reminder.id}_${day}`,
                alarmManager: {
                  allowWhileIdle: true
                }
              });
            }
          } else {
            triggers.push({
              timestamp: getUpcomingReminderTime(reminder),
              type: TriggerType.TIMESTAMP,
              id: reminder.id,
              alarmManager: {
                allowWhileIdle: true
              }
            });
          }

          break;
        case "year":
          {
            let timestamp = from
              .month(relativeTime.month())
              .date(relativeTime.date())
              .hour(relativeTime.hour())
              .minute(relativeTime.minute());
            // Timestamp must always be in future.
            if (timestamp.isBefore(from)) {
              do {
                timestamp = timestamp.add(1, "year");
              } while (timestamp.isBefore(from));
            }

            if (Platform.OS === "ios") {
              triggers.push({
                timestamp: timestamp.toDate().getTime() as number,
                type: TriggerType.TIMESTAMP,
                repeatFrequency: RepeatFrequency.YEARLY,
                id: `${reminder.id}`,
                alarmManager: {
                  allowWhileIdle: true
                }
              });
            } else {
              triggers.push({
                timestamp: timestamp.toDate().getTime() as number,
                type: TriggerType.TIMESTAMP,
                id: reminder.id,
                alarmManager: {
                  allowWhileIdle: true
                }
              });
            }
          }
          break;
      }
    }
  }
  return triggers;
}

async function unpinQuickNote() {
  remove("notesnook_note_input");
  SettingsService.set({ notifNotes: false });
}

async function removeScheduledNotification(reminder: Reminder, day: number) {
  return notifee.cancelTriggerNotification(
    day ? `${reminder.id}_${day}` : reminder.id
  );
}

async function getScheduledNotificationIds() {
  return notifee.getTriggerNotificationIds();
}

async function clearAllPendingTriggersForId(_id: string) {
  if (!_id) return;
  const ids = await getScheduledNotificationIds();
  for (const id of ids) {
    if (id.startsWith(_id)) {
      await notifee.cancelTriggerNotification(id);
    }
  }
}

function clearAll() {
  notifee.cancelDisplayedNotifications();
}

function clearAllTriggers() {
  notifee.cancelTriggerNotifications();
}

function getPinnedNotes(): DisplayedNotification[] {
  return pinned;
}

function isNotePinned(id: string) {
  if (Platform.OS !== "android") return false;
  return pinned.findIndex((notification) => notification.id === id) > -1;
}

function get(): Promise<DisplayedNotification[]> {
  return new Promise((resolve) => {
    if (Platform.OS === "ios") resolve([]);
    notifee.getDisplayedNotifications().then((notifications) => {
      pinned = notifications;
      resolve(notifications);
    });
  });
}

function init() {
  notifee.onBackgroundEvent(onEvent);
  notifee.onForegroundEvent(onEvent);
}

async function pinQuickNote() {
  useUserStore.setState({
    disableAppLockRequests: true
  });
  const permission = await checkAndRequestPermissions();
  useUserStore.setState({
    disableAppLockRequests: false
  });
  if (!permission) {
    return;
  }
  get().then((items) => {
    const notification = items.find((n) => n.id === "notesnook_note_input");
    if (notification) return;
    displayNotification({
      title: strings.quickNoteTitle(),
      message: strings.quickNoteContent(),
      ongoing: true,
      channelId: "silent",
      actions: ["ReplyInput", strings.hide()],
      reply_button_text: strings.takeNote(),
      reply_placeholder_text: strings.quickNotePlaceholder(),
      id: "notesnook_note_input"
    });
  });
}

/**
 * A function that checks if reminders need to be reconfigured &
 * reschedules them if anything has changed.
 */

async function setupReminders(checkNeedsScheduling = false) {
  const reminders = ((await db.reminders?.all.items()) as Reminder[]) || [];
  let notificationsCancelled = false;
  if (Platform.OS === "android") {
    // If the API level has changed, cancel all notifications.
    // This is to ensure that the app does not crash on Android 14+.
    const API_LEVEL = MMKV.getInt("android_apiLevel");
    if (API_LEVEL !== (Platform.Version as number)) {
      await notifee.cancelAllNotifications();
      notificationsCancelled = true;
      MMKV.setInt("android_apiLevel", Platform.Version as number);
    }
  }

  const triggers = await notifee.getTriggerNotifications();
  for (const reminder of reminders) {
    if (reminder.mode === "permanent") {
      await scheduleNotification(reminder);
    }

    // Skip reminders that are not repeating and their trigger date is in past.
    if (reminder.mode === "once" && dayjs().isAfter(reminder.date)) continue;

    if (!notificationsCancelled) {
      const pending = triggers.filter((t) =>
        t.notification.id?.startsWith(reminder.id)
      );

      let needsReschedule = pending.length === 0 ? true : false;
      if (!needsReschedule) {
        needsReschedule = pending[0].notification.data?.dateModified
          ? parseInt(pending[0].notification.data?.dateModified as string) <
            reminder.dateModified
          : true;
      }
      if (
        Platform.OS === "ios" &&
        reminder.mode === "repeat" &&
        pending.some((t) => t.notification.id?.includes("_once"))
      )
        needsReschedule = true;

      if (!needsReschedule && checkNeedsScheduling) continue;
    }

    await scheduleNotification(reminder);
  }
  // Check for any triggers whose notifications
  // have been removed.
  const staleTriggers: TriggerNotification[] = [];
  for (const trigger of triggers) {
    if (
      reminders.findIndex((r) => trigger.notification.id?.startsWith(r.id)) ===
      -1
    ) {
      staleTriggers.push(trigger);
    }
  }
  // Remove any stale triggers that are pending
  staleTriggers.forEach(
    (trigger) =>
      trigger.notification.id &&
      notifee.cancelTriggerNotification(trigger.notification.id as string)
  );
  updateRemindersForWidget();
}

class PinnedNotesStorage {
  static storageKey = "nn::pinnedNoteIds";
  static get() {
    const items = MMKV.getArray<string>(PinnedNotesStorage.storageKey);
    if (!items) return [];
    return items;
  }

  static add(id: string) {
    const items = PinnedNotesStorage.get();
    if (items.indexOf(id) === -1) {
      items.push(id);
      MMKV.setArray(PinnedNotesStorage.storageKey, items);
    }
  }

  static remove(id: string) {
    const items = PinnedNotesStorage.get();
    const index = items.indexOf(id);
    if (index > -1) {
      items.splice(index, 1);
      MMKV.setArray(PinnedNotesStorage.storageKey, items);
    }
  }

  static clear() {
    MMKV.removeItem(PinnedNotesStorage.storageKey);
  }
}

async function remove(id: string) {
  await notifee.cancelNotification(id);
  PinnedNotesStorage.remove(id);
  get().then(() => {
    eSendEvent("onUpdate", "unpin");
  });
}

async function pinNote(id: string) {
  try {
    const note = await db.notes.note(id as string);
    if (!note) return;
    PinnedNotesStorage.add(id);
    let text = await convertNoteToText(note, true);
    if (!text) text = "";
    const html = text.replace(/\n/g, "<br />");
    Notifications.displayNotification({
      title: note.title,
      message: note.headline || text,
      subtitle: "",
      bigText: html,
      ongoing: true,
      channelId: "silent",
      actions: [strings.unpin()],
      id: note.id
    });
  } catch (e) {
    /* empty */
  }
}

async function restorePinnedNotes() {
  const pinnedNotes = PinnedNotesStorage.get();
  Notifications.get().then(() => {
    for (const id of pinnedNotes) {
      if (!isNotePinned(id)) {
        pinNote(id);
      }
    }
  });
}

async function clearPinnedNotes() {
  const pinnedNotes = PinnedNotesStorage.get();
  for (const id of pinnedNotes) {
    remove(id);
  }
}

const Events = {
  onUpdate: "onUpdate"
};

const Notifications = {
  init,
  displayNotification,
  clearAll,
  remove,
  clearPinnedNotes,
  get,
  getPinnedNotes,
  pinQuickNote,
  unpinQuickNote,
  scheduleNotification,
  removeScheduledNotification,
  getScheduledNotificationIds,
  checkAndRequestPermissions,
  clearAllTriggers,
  setupReminders,
  getChannelId,
  isNotePinned,
  pinNote,
  Events,
  updateRemindersForWidget,
  restorePinnedNotes
};

export default Notifications;
