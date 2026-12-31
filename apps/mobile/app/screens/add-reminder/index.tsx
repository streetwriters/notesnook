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
import {
  getFormattedDate,
  useIsFeatureAvailable,
  usePromise
} from "@notesnook/common";
import { Note, Reminder } from "@notesnook/core";
import dayjs from "dayjs";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { db } from "../../common/database";
import { Radius, Spacing } from "../../common/design/spacing";
import { presentDateTimePicker } from "../../components/date-time-picker";
import { Dialog } from "../../components/dialog";
import { Header } from "../../components/header";
import PaywallSheet from "../../components/sheets/paywall";
import AppIcon from "../../components/ui/AppIcon";
import { Button } from "../../components/ui/button";
import FormInput, {
  createFormRef,
  validators
} from "../../components/ui/input/form-input";
import { presentDialog } from "../../components/dialog/functions";
import { Pressable } from "../../components/ui/pressable";
import LineSeparator from "../../components/ui/seperator/line-separator";
import { TimeSince } from "../../components/ui/time-since";
import Heading from "../../components/ui/typography/heading";
import Paragraph from "../../components/ui/typography/paragraph";
import { useNavigationFocus } from "../../hooks/use-navigation-focus";
import { eSendEvent, ToastManager } from "../../services/event-manager";
import Navigation, { NavigationProps } from "../../services/navigation";
import Notifications from "../../services/notifications";
import SettingsService from "../../services/settings";
import { useRelationStore } from "../../stores/use-relation-store";
import { useSettingStore } from "../../stores/use-setting-store";
import { eOnLoadNote } from "../../utils/events";
import { fluidTabsRef } from "../../utils/global-refs";
import { AppFontSize } from "../../utils/size";

// Frequency chips shown in the "Reminder frequency" section. "once" maps to
// reminderMode = "once", the rest map to reminderMode = "repeat" + recurringMode.
const FrequencyModes = ["once", "day", "week", "month", "year"] as const;
type FrequencyMode = (typeof FrequencyModes)[number];

const WeekDays = [0, 1, 2, 3, 4, 5, 6];
const WeekDaysMon = [1, 2, 3, 4, 5, 6, 0];
const MonthDays = new Array(31).fill(true);

const ReminderNotificationModes = {
  Silent: "silent",
  Vibrate: "vibrate",
  Urgent: "urgent"
} as const;

export default function AddReminder(props: NavigationProps<"AddReminder">) {
  const { reminder, reference } = props.route.params ?? {};
  useNavigationFocus(props.navigation, {
    focusOnInit: true,
    onFocus: () => {
      if (!props.route.params?.reminder) {
        setTimeout(() => {
          titleRef.current?.focus();
        }, 200);
      }
      return false;
    }
  });
  const handleBackNavigation = useCallback(() => {
    const routes = props.navigation.getState()?.routes;
    if (routes && routes.length <= 1) {
      props.navigation.navigate("FluidPanelsView" as any);
      return true;
    }
    Navigation.goBack();
    return true;
  }, [props.navigation]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      return handleBackNavigation();
    });
    return () => sub.remove();
  }, [handleBackNavigation]);

  const { colors, isDark } = useThemeColors();
  const weekFormat = useSettingStore((state) => state.weekFormat);
  const [reminderMode, setReminderMode] = useState<Reminder["mode"]>(
    reminder?.mode === "permanent" ? "once" : reminder?.mode || "once"
  );
  const [allDay, setAllDay] = useState(reminder?.mode === "permanent");
  const [recurringMode, setRecurringMode] = useState<Reminder["recurringMode"]>(
    reminder?.recurringMode || "week"
  );
  const [selectedDays, setSelectedDays] = useState<number[]>(
    reminder?.selectedDays || []
  );
  const [date, setDate] = useState<Date>(
    new Date(reminder?.date || Date.now())
  );
  const [reminderNotificationMode, setReminderNotificatioMode] = useState<
    Reminder["priority"]
  >(reminder?.priority || SettingsService.get().reminderNotificationMode);
  const [dateTimeSelected, setDateTimeSelected] = useState(!!reminder);
  const [frequencyExpanded, setFrequencyExpanded] = useState(true);
  const [moreOptionsExpanded, setMoreOptionsExpanded] = useState(false);
  const referencedItem = reference ? (reference as Note) : null;
  const recurringReminderFeature = useIsFeatureAvailable("recurringReminders");
  const activeReminderFeature = useIsFeatureAvailable("activeReminders");
  const formRef = useRef(
    createFormRef({
      title: reminder?.title || referencedItem?.title || "",
      description: reminder?.description || referencedItem?.headline || ""
    })
  );
  const title = useRef<string | undefined>(
    !reminder ? referencedItem?.title : reminder?.title
  );
  const details = useRef<string | undefined>(
    !reminder ? referencedItem?.headline : reminder?.description
  );
  const titleRef = useRef<TextInput>(null);
  const descriptionRef = useRef<TextInput>(null);
  const referencedNotes = usePromise(
    () =>
      reminder?.id
        ? db.relations
            .to({ id: reminder.id, type: "reminder" }, "note")
            .resolve()
        : null,
    [reminder?.id]
  );
  const [dateError, setDateError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [selectDayError, setSelectDayError] = useState<string>();
  React.useEffect(() => {
    const shortcut = useSettingStore.getState().pendingShortcut;
    if (shortcut?.type === "notesnook.action.newreminder") {
      useSettingStore.setState({
        pendingShortcut: null
      });
    }
  }, []);
  useEffect(() => {
    if (reminder || activeReminderFeature === undefined) return;
    if (!activeReminderFeature.isAllowed) {
      presentDialog({
        title: strings.upgrade(),
        paragraph: activeReminderFeature.error,
        positiveText: strings.upgrade(),
        negativeText: strings.cancel(),
        positivePress: async () => {
          PaywallSheet.present(activeReminderFeature);
        },
        onClose: () => {
          props.navigation.navigate("FluidPanelsView" as any);
        }
      });
    }
  }, [activeReminderFeature]);

  const isRecurringLocked = recurringReminderFeature?.isAllowed === false;
  // A recurring reminder created on a paid plan keeps its own frequency.
  const savedFrequency =
    reminder?.mode === "repeat" ? reminder.recurringMode : undefined;
  const visibleFrequencies = isRecurringLocked
    ? FrequencyModes.filter(
        (mode) => mode === "once" || mode === savedFrequency
      )
    : FrequencyModes;
  // The frequency chip currently reflected by reminderMode + recurringMode.
  const currentFrequency: FrequencyMode =
    reminderMode === "once" ? "once" : recurringMode || "week";
  // Once and yearly reminders pick a specific date; daily/weekly/monthly only a time.
  const showDatePicker = reminderMode === "once" || recurringMode === "year";
  const showDaySelector =
    reminderMode === "repeat" &&
    (recurringMode === "week" || recurringMode === "month");

  const handleConfirm = (mode: "date" | "time", selected: Date) => {
    setDateError(undefined);
    let next = new Date(date);
    if (mode === "time") {
      next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    } else {
      next.setFullYear(
        selected.getFullYear(),
        selected.getMonth(),
        selected.getDate()
      );
      if (
        reminderMode === "once" &&
        !dayjs(next).isAfter(new Date(), "minute")
      ) {
        next = dayjs().add(1, "minute").startOf("minute").toDate();
      }
    }
    setDateTimeSelected(true);
    setDate(next);
  };

  const openPicker = (mode: "date" | "time") => {
    presentDateTimePicker({
      mode,
      date,
      minDate:
        reminderMode === "once" &&
        (mode === "date" || dayjs(date).isSame(new Date(), "day"))
          ? new Date()
          : undefined,
      onConfirm: (selected) => handleConfirm(mode, selected),
      description:
        mode === "date"
          ? strings.selectReminderDate()
          : strings.selectReminderTime()
    });
  };

  const selectFrequency = (mode: FrequencyMode) => {
    if (
      mode !== "once" &&
      mode !== savedFrequency &&
      recurringReminderFeature &&
      !recurringReminderFeature?.isAllowed
    ) {
      PaywallSheet.present(recurringReminderFeature);
      return;
    }
    setSelectDayError(undefined);
    if (mode === "once") {
      setReminderMode("once");
      return;
    }
    setReminderMode("repeat");
    setRecurringMode(mode as Reminder["recurringMode"]);
    if (mode === "week") {
      setSelectedDays((days) => (days.length ? days : [date.getDay()]));
    } else if (mode === "month") {
      setSelectedDays((days) => (days.length ? days : [date.getDate()]));
    } else {
      setSelectedDays([]);
    }
  };

  const toggleDay = (day: number) => {
    setSelectDayError(undefined);
    setSelectedDays((days) => {
      if (days.indexOf(day) > -1) {
        return days.filter((d) => d !== day);
      }
      return [...days, day];
    });
  };

  function getSelectedDaysText(selectedDays: number[]) {
    return [...selectedDays]
      .sort((a, b) => a - b)
      .map((day, index) => {
        const isLast = index === selectedDays.length - 1;
        const isSecondLast = index === selectedDays.length - 2;
        const joinWith = isSecondLast ? " & " : isLast ? "" : ", ";
        return recurringMode === "week"
          ? strings.weekDayNames[day as keyof typeof strings.weekDayNames]() +
              joinWith
          : strings.dayOfMonthOrdinal(day) + joinWith;
      })
      .join("");
  }

  async function saveReminder() {
    if (savingRef.current) return;
    try {
      if (!formRef.current.validate()) return;

      const mode: Reminder["mode"] = allDay ? "permanent" : reminderMode;

      if (mode !== "permanent" && !dateTimeSelected) {
        setDateError(
          showDatePicker
            ? "Please select a date and time"
            : "Please select a time"
        );
        return;
      }

      if (date.getTime() < Date.now() && mode === "once") {
        setDateError(strings.dateError());
        return;
      }

      if (
        mode === "repeat" &&
        recurringMode !== "day" &&
        recurringMode !== "year" &&
        selectedDays.length === 0
      ) {
        setSelectDayError(strings.selectDayError());
        return;
      }

      if (!date && mode !== "permanent") return;

      savingRef.current = true;
      setSaving(true);
      date.setSeconds(0, 0);

      const reminderId = await db.reminders?.add({
        id: reminder?.id,
        date: date?.getTime(),
        priority: reminderNotificationMode,
        title: title.current,
        description: details.current,
        recurringMode: recurringMode,
        selectedDays: selectedDays,
        mode: mode,
        localOnly: mode === "permanent",
        snoozeUntil:
          date?.getTime() > Date.now() ? undefined : reminder?.snoozeUntil,
        disabled: false
      });
      if (!reminderId) return;
      const _reminder = await db.reminders?.reminder(reminderId);

      if (reference && _reminder) {
        await db.relations?.add(reference, {
          id: _reminder?.id as string,
          type: _reminder?.type
        });
      }

      const hasPermission =
        await Notifications.checkAndRequestPermissions(true);
      if (hasPermission) {
        Notifications.scheduleNotification(_reminder as Reminder);
      }

      Navigation.queueRoutesForUpdate();
      useRelationStore.getState().update();
      handleBackNavigation();
      if (!reminder) {
        ToastManager.show({
          type: "success",
          message: strings.reminderCreated(),
          context: "global"
        });
      }
    } catch (e) {
      ToastManager.error(e as Error, undefined);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const KeyboardViewIOS = Platform.OS === "ios" ? KeyboardAvoidingView : View;

  return (
    <SafeAreaView
      style={{
        backgroundColor: colors.primary.background,
        flex: 1
      }}
    >
      <KeyboardViewIOS
        behavior="padding"
        style={{
          flex: 1
        }}
      >
        <Header
          title={reminder ? strings.editReminder() : strings.newReminder()}
          canGoBack
          onLeftMenuButtonPress={handleBackNavigation}
          style={{
            backgroundColor: "transparent"
          }}
        />
        <LineSeparator paddingHorizontal={Spacing.LEVEL_3} />

        <Dialog context="local" />
        <ScrollView
          style={{
            flex: 1
          }}
          contentContainerStyle={{
            paddingHorizontal: Spacing.LEVEL_3,
            paddingVertical: Spacing.LEVEL_3,
            gap: Spacing.LEVEL_3
          }}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
        >
          {/* Title + short detail */}
          <View style={{ gap: Spacing.LEVEL_2 }}>
            <FormInput
              name="title"
              validators={[validators.required(strings.titleIsRequired())]}
              formRef={formRef}
              fwdRef={titleRef}
              label={strings.title()}
              defaultValue={reminder?.title || referencedItem?.title}
              placeholder={strings.reminderTitlePlaceholder()}
              placeholderTextColor={colors.primary.paragraph}
              fontSize={AppFontSize.sm}
              inputStyle={{
                paddingVertical: Spacing.LEVEL_2
              }}
              onChangeText={(text) => (title.current = text)}
              onSubmitEditing={() => {
                descriptionRef.current?.focus();
              }}
            />

            <FormInput
              name="description"
              validators={[]}
              formRef={formRef}
              label={strings.reminderShortDetail()}
              defaultValue={
                reminder ? reminder?.description : referencedItem?.headline
              }
              fwdRef={descriptionRef}
              placeholder={strings.reminderDetailsPlaceholder()}
              placeholderTextColor={colors.primary.paragraph}
              containerStyle={{
                maxHeight: 100
              }}
              fontSize={AppFontSize.sm}
              multiline
              textAlignVertical="top"
              inputStyle={{
                minHeight: 64,
                paddingVertical: Spacing.LEVEL_2
              }}
              onChangeText={(text) => (details.current = text)}
            />
          </View>

          <View
            style={{
              gap: Spacing.LEVEL_3
            }}
          >
            {/* Reminder frequency */}
            <View style={{ gap: Spacing.LEVEL_2 }}>
              <Heading fontSize="LG" lineHeight="100%">
                {strings.reminderFrequency()}
              </Heading>

              <Pressable
                type={frequencyExpanded ? "selected" : "secondary-outline"}
                onPress={() => setFrequencyExpanded((v) => !v)}
                style={{
                  width: "100%",
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: Spacing.LEVEL_1,
                  padding: Spacing.LEVEL_2,
                  borderRadius: frequencyExpanded ? Radius.XS : Radius.S
                }}
              >
                <View style={{ flex: 1, gap: Spacing.LEVEL_0_6 }}>
                  <Heading fontFamily="MEDIUM" fontSize="MD" lineHeight="100%">
                    {`${strings.reminderModes("repeat")}: ${
                      currentFrequency === "once"
                        ? strings.reminderModes("once")
                        : strings.recurringModes(currentFrequency)
                    }`}
                  </Heading>
                  <Paragraph
                    fontSize="SM"
                    color={colors.primary.paragraph}
                    lineHeight="120%"
                  >
                    {strings.reminderFrequencyDescription(currentFrequency)}
                  </Paragraph>
                </View>
                <AppIcon
                  name={frequencyExpanded ? "caret-up" : "caret-down"}
                  iconFamily="notesnook"
                  size={AppFontSize.md}
                  color={colors.primary.icon}
                />
              </Pressable>

              {frequencyExpanded ? (
                <>
                  <View
                    style={{
                      flexDirection: "row",
                      flexWrap: "wrap",
                      rowGap: Spacing.LEVEL_1,
                      columnGap: Spacing.LEVEL_2
                    }}
                  >
                    {visibleFrequencies.map((mode) => {
                      const selected = currentFrequency === mode;
                      return (
                        <Pressable
                          key={mode}
                          type={selected ? "selected" : "transparent"}
                          onPress={() => selectFrequency(mode)}
                          style={{
                            width: "auto",
                            alignSelf: "flex-start",
                            paddingHorizontal: Spacing.LEVEL_3,
                            paddingVertical: Spacing.LEVEL_0_6,
                            borderRadius: Radius.XS,
                            borderWidth: 1,
                            borderColor: selected
                              ? "transparent"
                              : colors.primary.border
                          }}
                        >
                          <Paragraph
                            fontSize="SM"
                            lineHeight="120%"
                            color={
                              selected
                                ? colors.selected.paragraph
                                : colors.secondary.paragraph
                            }
                          >
                            {mode === "once"
                              ? strings.reminderModes("once")
                              : strings.recurringModes(mode)}
                          </Paragraph>
                        </Pressable>
                      );
                    })}
                    {isRecurringLocked ? (
                      <Pressable
                        type="transparent"
                        onPress={() =>
                          PaywallSheet.present(recurringReminderFeature)
                        }
                        style={{
                          width: "auto",
                          alignSelf: "flex-start",
                          flexDirection: "row",
                          gap: Spacing.LEVEL_0_6,
                          paddingHorizontal: Spacing.LEVEL_3,
                          paddingVertical: Spacing.LEVEL_0_6,
                          borderRadius: Radius.XS,
                          borderWidth: 1,
                          borderColor: colors.primary.border
                        }}
                      >
                        <AppIcon
                          name="crown-simple"
                          iconFamily="notesnook"
                          size={AppFontSize.sm}
                          color={colors.static.yellow}
                        />
                        <Paragraph
                          fontSize="SM"
                          lineHeight="120%"
                          color={colors.secondary.paragraph}
                        >
                          {strings.upgradeForRecurringReminders()}
                        </Paragraph>
                      </Pressable>
                    ) : null}
                  </View>

                  {showDaySelector ? (
                    <View style={{ gap: Spacing.LEVEL_2 }}>
                      <Heading fontSize="LG" lineHeight="100%">
                        {recurringMode === "month"
                          ? strings.selectDate()
                          : strings.reminderSelectDays()}
                      </Heading>
                      <View>
                        <ScrollView
                          horizontal
                          contentContainerStyle={{
                            gap:
                              recurringMode === "week"
                                ? Spacing.LEVEL_1
                                : Spacing.LEVEL_1_10
                          }}
                        >
                          {recurringMode === "week"
                            ? (weekFormat === "Mon"
                                ? WeekDaysMon
                                : WeekDays
                              ).map((day) => {
                                const selected = selectedDays.indexOf(day) > -1;
                                return (
                                  <Pressable
                                    key={day + "weekday"}
                                    type={selected ? "selected" : "transparent"}
                                    onPress={() => toggleDay(day)}
                                    style={{
                                      width: "auto",
                                      paddingHorizontal: Spacing.LEVEL_2,
                                      paddingVertical: Spacing.LEVEL_1,
                                      justifyContent: "center",
                                      alignItems: "center",
                                      borderRadius: Radius.XS,
                                      borderWidth: 1,
                                      borderColor: selected
                                        ? "transparent"
                                        : colors.primary.separator
                                    }}
                                  >
                                    <Paragraph
                                      fontSize="SM"
                                      lineHeight="100%"
                                      color={
                                        selected
                                          ? colors.selected.paragraph
                                          : colors.secondary.paragraph
                                      }
                                    >
                                      {strings.weekDayNamesShort[
                                        day as keyof typeof strings.weekDayNamesShort
                                      ]().charAt(0)}
                                    </Paragraph>
                                  </Pressable>
                                );
                              })
                            : MonthDays.map((_, index) => {
                                const day = index + 1;
                                const selected = selectedDays.indexOf(day) > -1;
                                return (
                                  <Pressable
                                    key={day + "monthday"}
                                    type={selected ? "selected" : "transparent"}
                                    onPress={() => toggleDay(day)}
                                    style={{
                                      width: "auto",
                                      paddingHorizontal: Spacing.LEVEL_2,
                                      paddingVertical: Spacing.LEVEL_1,
                                      borderRadius: Radius.XS,
                                      justifyContent: "center",
                                      alignItems: "center",
                                      borderWidth: 1,
                                      borderColor: selected
                                        ? "transparent"
                                        : colors.primary.separator
                                    }}
                                  >
                                    <Paragraph
                                      fontSize="SM"
                                      lineHeight="100%"
                                      color={
                                        selected
                                          ? colors.selected.paragraph
                                          : colors.secondary.paragraph
                                      }
                                    >
                                      {day}
                                    </Paragraph>
                                  </Pressable>
                                );
                              })}
                        </ScrollView>
                      </View>
                      {selectDayError ? (
                        <Paragraph fontSize="XS" color={colors.error.icon}>
                          <AppIcon
                            color={colors.error.accent}
                            name="alert-circle-outline"
                            size={AppFontSize.sm - 1}
                          />{" "}
                          {selectDayError}
                        </Paragraph>
                      ) : null}
                    </View>
                  ) : null}
                </>
              ) : null}
            </View>

            {/* Date & time */}
            <View style={{ gap: Spacing.LEVEL_3 }}>
              <View style={{ gap: Spacing.LEVEL_2 }}>
                <Heading fontSize="LG" lineHeight="100%">
                  {showDatePicker
                    ? strings.selectDateAndTime()
                    : strings.selectTimeHeading()}
                </Heading>
                <View style={{ flexDirection: "row", gap: Spacing.LEVEL_2 }}>
                  {showDatePicker ? (
                    <DateTimeField
                      value={
                        dateTimeSelected
                          ? getFormattedDate(date, "date")
                          : strings.selectDatesPlaceholder()
                      }
                      icon="calendar-blank"
                      onPress={() => openPicker("date")}
                    />
                  ) : null}
                  <DateTimeField
                    value={
                      dateTimeSelected
                        ? getFormattedDate(date, "time")
                        : strings.selectTimePlaceholder()
                    }
                    icon="clock"
                    onPress={() => openPicker("time")}
                  />
                </View>
              </View>

              {reminderMode === "repeat" && !allDay ? (
                <Paragraph
                  fontSize="XS"
                  lineHeight="100%"
                  color={colors.secondary.paragraph}
                  style={{ fontStyle: "italic", marginTop: -Spacing.LEVEL_0 }}
                >
                  {recurringMode === "day"
                    ? strings.reminderRepeatStrings.day(
                        getFormattedDate(date, "time")
                      )
                    : recurringMode === "year"
                      ? strings.reminderRepeatsYearly(
                          dayjs(date).format("MMMM D"),
                          getFormattedDate(date, "time")
                        )
                      : selectedDays.length === 7 && recurringMode === "week"
                        ? strings.reminderRepeatStrings.week.daily(
                            getFormattedDate(date, "time")
                          )
                        : recurringMode === "week"
                          ? strings.reminderRepeatsWeekly(
                              selectedDays.length
                                ? getSelectedDaysText(selectedDays)
                                : strings.reminderSelectedDays(),
                              getFormattedDate(date, "time")
                            )
                          : strings.reminderRepeatsMonthly(
                              selectedDays.length
                                ? strings.reminderDaysOfMonth(
                                    getSelectedDaysText(selectedDays)
                                  )
                                : strings.reminderSelectedDays(),
                              getFormattedDate(date, "time")
                            )}
                </Paragraph>
              ) : null}
              {dateError ? (
                <Paragraph fontSize="XS" color={colors.error.icon}>
                  <AppIcon
                    color={colors.error.accent}
                    name="alert-circle-outline"
                    size={AppFontSize.sm - 1}
                  />{" "}
                  {dateError}
                </Paragraph>
              ) : null}
            </View>
          </View>

          {/* More options */}
          <View style={{ gap: Spacing.LEVEL_3 }}>
            <Pressable
              type={moreOptionsExpanded ? "selected" : "transparent"}
              onPress={() => setMoreOptionsExpanded((v) => !v)}
              style={{
                width: "100%",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                padding: Spacing.LEVEL_2,
                borderRadius: moreOptionsExpanded ? Radius.S_2 : Radius.XS,
                borderWidth: moreOptionsExpanded ? 0 : 1,
                borderColor: colors.secondary.border
              }}
            >
              <Heading
                fontFamily="MEDIUM"
                fontSize="MD"
                lineHeight="100%"
                color={
                  moreOptionsExpanded
                    ? colors.selected.paragraph
                    : colors.primary.heading
                }
              >
                {strings.moreOptions()}
              </Heading>
              <AppIcon
                name={moreOptionsExpanded ? "caret-up" : "caret-down"}
                iconFamily="notesnook"
                size={AppFontSize.md}
                color={colors.primary.icon}
              />
            </Pressable>

            {moreOptionsExpanded ? (
              <>
                {Platform.OS !== "ios" ? (
                  <Pressable
                    type="secondary"
                    onPress={() => setAllDay((v) => !v)}
                    style={{
                      width: "100%",
                      flexDirection: "row",
                      alignItems: "center",
                      gap: Spacing.LEVEL_1,
                      padding: Spacing.LEVEL_2,
                      borderRadius: Radius.S_2
                    }}
                  >
                    <View style={{ flex: 1, gap: Spacing.LEVEL_0_6 }}>
                      <Heading fontSize="MD" lineHeight="100%">
                        {strings.allDayReminder()}
                      </Heading>
                      <Paragraph
                        fontSize="SM"
                        color={colors.primary.paragraph}
                        lineHeight="120%"
                      >
                        {strings.allDayReminderDescription()}
                      </Paragraph>
                    </View>
                    <AppIcon
                      name={allDay ? "toggle-on" : "toggle-off"}
                      iconFamily="notesnook"
                      size={AppFontSize.md}
                      color={
                        allDay
                          ? [colors.primary.accent, colors.primary.background]
                          : [colors.disabled.icon, colors.primary.background]
                      }
                    />
                  </Pressable>
                ) : null}

                <View style={{ gap: Spacing.LEVEL_2 }}>
                  <Heading fontSize="MD" lineHeight="100%">
                    {strings.alertMode()}
                  </Heading>
                  <View style={{ flexDirection: "row", gap: Spacing.LEVEL_2 }}>
                    {Object.keys(ReminderNotificationModes).map((key) => {
                      const value =
                        ReminderNotificationModes[
                          key as keyof typeof ReminderNotificationModes
                        ];
                      const selected = reminderNotificationMode === value;
                      return (
                        <Pressable
                          key={key}
                          type={selected ? "selected" : "transparent"}
                          style={{
                            flex: 1,
                            width: "auto",
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: Spacing.LEVEL_1,
                            padding: Spacing.LEVEL_2,
                            borderRadius: Radius.XS,
                            borderWidth: 1,
                            borderColor: selected
                              ? "transparent"
                              : colors.primary.separator
                          }}
                          onPress={() => {
                            SettingsService.set({
                              reminderNotificationMode: value
                            });
                            setReminderNotificatioMode(value);
                          }}
                        >
                          <AppIcon
                            name={
                              key === "Silent"
                                ? "bell-simple-slash"
                                : key === "Vibrate"
                                  ? "vibrate"
                                  : "speaker-high"
                            }
                            iconFamily="notesnook"
                            size={AppFontSize.md}
                            color={
                              selected
                                ? colors.selected.icon
                                : colors.secondary.icon
                            }
                          />
                          <Paragraph
                            fontSize="SM"
                            lineHeight="100%"
                            fontFamily={selected ? "MEDIUM" : "REGULAR"}
                            color={
                              selected
                                ? colors.selected.paragraph
                                : colors.secondary.paragraph
                            }
                          >
                            {strings.reminderNotificationModes(
                              key as keyof typeof ReminderNotificationModes
                            )}
                          </Paragraph>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </>
            ) : null}
          </View>

          {/* Referenced notes */}
          {referencedNotes &&
          referencedNotes.status === "fulfilled" &&
          referencedNotes.value !== null &&
          referencedNotes.value?.length > 0 ? (
            <View
              style={{
                gap: Spacing.LEVEL_2
              }}
            >
              <Heading fontSize="LG" lineHeight="100%">
                {strings.referencedIn()}
              </Heading>
              {referencedNotes.value.map((item) => (
                <Pressable
                  key={item.id}
                  style={{
                    justifyContent: "space-between",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: Spacing.LEVEL_1,
                    paddingHorizontal: Spacing.LEVEL_2,
                    paddingVertical: Spacing.LEVEL_1_10,
                    borderRadius: Radius.XS
                  }}
                  onPress={() => {
                    Navigation.navigate("FluidPanelsView");
                    fluidTabsRef.current?.goToPage("editor");
                    eSendEvent(eOnLoadNote, {
                      item: item
                    });
                  }}
                  type="secondary-outline"
                >
                  <Paragraph
                    fontSize="SM"
                    color={colors.primary.paragraph}
                    numberOfLines={1}
                    style={{ flexShrink: 1 }}
                  >
                    {item.title}
                  </Paragraph>
                  <TimeSince
                    style={{
                      fontSize: AppFontSize.xs,
                      color: colors.secondary.paragraph
                    }}
                    time={item.dateEdited}
                    updateFrequency={
                      Date.now() - item.dateEdited < 60000 ? 2000 : 60000
                    }
                  />
                </Pressable>
              ))}
            </View>
          ) : null}
        </ScrollView>

        {/* Bottom sticky action */}
        <View
          style={{
            paddingHorizontal: Spacing.LEVEL_3,
            paddingVertical: Spacing.LEVEL_3,
            borderTopWidth: 1,
            borderTopColor: colors.secondary.border,
            backgroundColor: colors.primary.background,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: -3 },
            shadowOpacity: 0.05,
            shadowRadius: 13.5,
            elevation: 8
          }}
        >
          <Button
            title={reminder ? strings.saveReminder() : strings.createReminder()}
            type="accent"
            width="100%"
            fontSize={AppFontSize.md}
            style={{
              paddingVertical: Spacing.LEVEL_2,
              borderRadius: Radius.S
            }}
            loading={saving}
            onPress={saveReminder}
          />
        </View>
      </KeyboardViewIOS>
    </SafeAreaView>
  );
}

type DateTimeFieldProps = {
  value: string;
  icon: string;
  onPress: () => void;
};

function DateTimeField({ value, icon, onPress }: DateTimeFieldProps) {
  const { colors } = useThemeColors();
  return (
    <Pressable
      type="secondary-simple"
      onPress={onPress}
      style={{
        flex: 1,
        width: "auto",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: Spacing.LEVEL_1,
        height: Spacing.LEVEL_8,
        paddingHorizontal: Spacing.LEVEL_2,
        borderRadius: Radius.XS
      }}
    >
      <Paragraph
        fontSize="SM"
        lineHeight="120%"
        color={colors.primary.paragraph}
        numberOfLines={1}
      >
        {value}
      </Paragraph>
      <AppIcon
        name={icon}
        iconFamily="notesnook"
        size={AppFontSize.md}
        color={colors.primary.icon}
      />
    </Pressable>
  );
}

AddReminder.present = (reminder?: Reminder, reference?: Note) => {
  Navigation.navigate("AddReminder", {
    reminder,
    reference
  });
};
