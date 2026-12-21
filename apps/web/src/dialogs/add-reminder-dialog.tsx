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

import NoteItem from "../components/note";
import Dialog from "../components/dialog";
import Field from "../components/field";
import { Box, Flex, Label, Text } from "@theme-ui/components";
import dayjs, { type Dayjs } from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { useRef, useState } from "react";
import { db } from "../common/db";
import { useStore } from "../stores/reminder-store";
import { useStore as useSettingsStore } from "../stores/setting-store";
import { showToast } from "../utils/toast";
import { CalendarDots, CaretDown, Clock, Pro } from "../components/icons";
import { RadioButton } from "../components/radio-button";
import { usePersistentState } from "../hooks/use-persistent-state";
import { DayPicker } from "../components/day-picker";
import { PopupPresenter, Button } from "@notesnook/ui";
import { useStore as useThemeStore } from "../stores/theme-store";
import { Select } from "../components/select";
import {
  getFormattedDate,
  useIsFeatureAvailable,
  usePromise
} from "@notesnook/common";
import { getTimeFormat } from "@notesnook/core";
import { Note, Reminder } from "@notesnook/core";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { i18n, strings } from "@notesnook/intl";
import { checkFeature } from "../common";
import { setTimeOnly, setDateOnly } from "../utils/date-time";
import Skeleton from "react-loading-skeleton";

dayjs.extend(customParseFormat);

const MAX_DATE = dayjs().add(99, "year").endOf("year").toDate();

export type AddReminderDialogProps = BaseDialogProps<boolean> & {
  reminder?: Reminder;
  note?: Note;
};

type ValueOf<T> = T[keyof T];

const Modes = {
  ONCE: "once",
  REPEAT: "repeat",
  PERMANENT: "permanent"
} as const;

const Priorities = {
  SILENT: "silent",
  VIBRATE: "vibrate",
  URGENT: "urgent"
} as const;

const RecurringModes = {
  WEEK: "week",
  MONTH: "month",
  YEAR: "year",
  DAY: "day"
} as const;

const modes = [
  {
    id: Modes.ONCE,
    title: "Once"
  },
  {
    id: Modes.REPEAT,
    title: "Repeat"
  }
];
const priorities = [
  {
    id: Priorities.SILENT,
    title: "Silent"
  },
  {
    id: Priorities.VIBRATE,
    title: "Vibrate"
  },
  {
    id: Priorities.URGENT,
    title: "Urgent"
  }
];
const recurringModes = [
  {
    id: RecurringModes.DAY,
    title: "Daily",
    options: []
  },
  {
    id: RecurringModes.WEEK,
    title: "Weekly",
    options: new Array(7).fill(0).map((_, i) => i)
  },
  {
    id: RecurringModes.MONTH,
    title: "Monthly",
    options: new Array(31).fill(0).map((_, i) => i + 1)
  },
  {
    id: RecurringModes.YEAR,
    title: "Yearly",
    options: []
  }
];

export const AddReminderDialog = DialogManager.register(
  function AddReminderDialog(props: AddReminderDialogProps) {
    const { reminder, note } = props;

    const weekFormat = useSettingsStore((store) => store.weekFormat);
    const weekDays = getWeekDays(weekFormat);
    const [selectedDays, setSelectedDays] = useState<number[]>(
      reminder?.selectedDays ?? []
    );
    const [recurringMode, setRecurringMode] = useState<
      ValueOf<typeof RecurringModes>
    >(reminder?.recurringMode ?? RecurringModes.DAY);
    const [mode, setMode] = useState<ValueOf<typeof Modes>>(
      reminder?.mode ?? Modes.ONCE
    );
    const [priority, setPriority] = usePersistentState<
      ValueOf<typeof Priorities>
    >("reminders:default_priority", reminder?.priority ?? Priorities.VIBRATE);
    const [date, setDate] = useState(dayjs(reminder?.date));
    const [title, setTitle] = useState<string>(
      note?.title ?? reminder?.title ?? ""
    );
    const [description, setDescription] = useState<string>(
      note?.headline ?? reminder?.description ?? ""
    );
    const [showCalendar, setShowCalendar] = useState(false);
    const [showMonthlyDays, setShowMonthlyDays] = useState(false);
    const [isReminderDateValid, setIsReminderDateValid] = useState(true);
    const refresh = useStore((state) => state.refresh);
    const theme = useThemeStore((store) => store.colorScheme);
    const dateInputRef = useRef<HTMLInputElement>(null);
    const monthlyDaysRef = useRef<HTMLButtonElement>(null);
    const repeatModeAvailability = useIsFeatureAvailable("recurringReminders");
    const referencedNotes = usePromise(async () => {
      if (!reminder?.id) return null;
      const notes = await db.relations
        .to({ id: reminder.id, type: "reminder" }, "note")
        .resolve();
      return Promise.all(
        notes.map(async (note) => ({
          note,
          color: (await db.relations.to(note, "color").resolve(1))[0]
        }))
      );
    }, [reminder?.id]);

    return (
      <Dialog
        isOpen={true}
        title={reminder ? strings.editReminder() : strings.newReminder()}
        testId="add-reminder-dialog"
        onClose={() => props.onClose(false)}
        sx={{ fontFamily: "body" }}
        width={700}
        positiveButton={{
          text: reminder ? strings.save() : strings.add(),
          disabled:
            !title ||
            !isReminderDateValid ||
            (mode !== Modes.ONCE &&
              recurringMode !== RecurringModes.DAY &&
              recurringMode !== RecurringModes.YEAR &&
              !selectedDays.length),
          onClick: async () => {
            if (mode !== Modes.REPEAT && date.isBefore(dayjs())) {
              showToast("error", strings.dateError());
              return;
            }

            if (mode !== Modes.REPEAT && date.isAfter(MAX_DATE)) {
              showToast(
                "error",
                strings.maximumReminderDate(getFormattedDate(MAX_DATE, "date"))
              );
              return;
            }

            if (!("Notification" in window)) {
              showToast("warn", strings.remindersNotSupported());
            } else {
              const permissionResult = await Notification.requestPermission();
              if (!IS_TESTING && permissionResult !== "granted") {
                showToast("warn", strings.noNotificationPermission());
              }
            }

            const id = await db.reminders.add({
              id: reminder?.id,
              recurringMode,
              mode,
              priority,
              selectedDays,
              date: date.valueOf(),
              title,
              description,
              disabled: false,
              ...(date.isAfter(dayjs()) ? { snoozeUntil: 0 } : {})
            });

            if (id && note) {
              await db.relations.add(note, { id, type: "reminder" });
            }

            refresh();
            showToast("success", "Reminder created!");
            props.onClose(true);
          }
        }}
        negativeButton={{
          text: strings.cancel(),
          onClick: () => props.onClose(false)
        }}
      >
        <ReminderSection title={strings.reminderDetails()}>
          <Flex sx={{ gap: "spacing6", flexDirection: "column" }}>
            <Field
              id="title"
              label={strings.title()}
              required
              value={title}
              placeholder={strings.reminderTitlePlaceholder()}
              data-test-id="title-input"
              styles={{
                input: {
                  height: "45px",
                  fontSize: "body",
                  px: "spacing4",
                  py: "spacing6"
                }
              }}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setTitle(e.target.value)
              }
            />
            <Field
              as="textarea"
              id="description"
              label={`${strings.description()} (${strings.optional()})`}
              data-test-id="description-input"
              placeholder={strings.reminderDetailsPlaceholder()}
              value={description}
              styles={{
                input: {
                  height: "100px",
                  resize: "both",
                  fontSize: "body",
                  px: "spacing4",
                  py: "spacing6"
                },
                helpText: {
                  fontSize: "body"
                }
              }}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setDescription(e.target.value)
              }
            />
          </Flex>
        </ReminderSection>
        <ReminderSection title={strings.reminderModes("repeat")}>
          <Flex sx={{ gap: "spacing4", alignItems: "center" }}>
            {modes.map((m) => (
              <RadioButton
                key={m.id}
                id={`mode-${m.id}`}
                name="mode"
                testId={`mode-${m.id}`}
                label={strings.reminderModes(m.id)}
                selected={m.id === mode}
                disabled={
                  m.id === "repeat" && !repeatModeAvailability?.isAllowed
                }
                proIcon={
                  m.id === "repeat" && !repeatModeAvailability?.isAllowed ? (
                    <Pro size={13} />
                  ) : undefined
                }
                onSelect={() => {
                  setMode(m.id);
                  setRecurringMode(RecurringModes.DAY);
                  setSelectedDays([]);
                }}
                sx={{ width: "fit-content" }}
              />
            ))}
          </Flex>
          {mode === Modes.REPEAT ? (
            <>
              <Flex
                sx={{
                  alignItems: "center",
                  gap: "spacing4",
                  mt: "spacing6",
                  justifyContent: "space-between"
                }}
              >
                {recurringModes.map((mode) => (
                  <RadioButton
                    key={mode.id}
                    id={`recurring-mode-${mode.id}`}
                    name={`recurring-mode-${mode.id}`}
                    testId={`recurring-mode-${mode.id}`}
                    label={strings.recurringModes(mode.id)}
                    selected={mode.id === recurringMode}
                    sx={{ flex: 1 }}
                    onSelect={() => {
                      setRecurringMode(mode.id);
                      setSelectedDays([]);
                    }}
                  />
                ))}
              </Flex>
            </>
          ) : null}
        </ReminderSection>

        <ReminderSection title={strings.schedule()}>
          <Flex
            sx={{
              gap: "spacing6",
              flexDirection: "row"
            }}
          >
            {mode === Modes.ONCE ? (
              <>
                <Field
                  id="date"
                  label={strings.selectDate()}
                  required
                  inputRef={dateInputRef}
                  data-test-id="date-input"
                  placeholder={`${db.settings.getDateFormat()}`}
                  action={{
                    icon: CalendarDots,
                    onClick() {
                      setShowCalendar(true);
                    }
                  }}
                  sx={{ flex: 1 }}
                  styles={{
                    input: {
                      height: "45px",
                      fontSize: "body",
                      px: "spacing4",
                      py: "spacing6"
                    }
                  }}
                  validate={(t) => {
                    const isValid = dayjs(
                      t,
                      db.settings.getDateFormat(),
                      true
                    ).isValid();
                    setIsReminderDateValid(isValid);
                    return isValid;
                  }}
                  defaultValue={date.format(db.settings.getDateFormat())}
                  onChange={(e) =>
                    setDate((d) => setDateOnly(e.target.value, d))
                  }
                />
                <PopupPresenter
                  isOpen={showCalendar}
                  onClose={() => setShowCalendar(false)}
                  position={{
                    isTargetAbsolute: true,
                    target: dateInputRef.current,
                    location: "below",
                    yOffset: 10
                  }}
                >
                  <DayPicker
                    sx={{
                      bg: "background",
                      p: 2,
                      boxShadow: `0px 0px 25px 5px ${
                        theme === "dark" ? "#000000aa" : "#0000004e"
                      }`,
                      borderRadius: "dialog",
                      width: 300
                    }}
                    selected={dayjs(date).toDate()}
                    minDate={new Date()}
                    maxDate={MAX_DATE}
                    onSelect={(day) => {
                      if (!day) return;
                      const date = getFormattedDate(day, "date");
                      setDate((d) => setDateOnly(date, d));
                      if (dateInputRef.current)
                        dateInputRef.current.value = date;
                    }}
                  />
                </PopupPresenter>
              </>
            ) : recurringMode === RecurringModes.YEAR ? (
              <Flex sx={{ flex: 1, gap: "spacing6" }}>
                <ReminderSelect
                  id="month"
                  label={strings.selectMonth()}
                  value={`${dayjs(date).month()}`}
                  options={getMonthNames().map((month, index) => ({
                    value: `${index}`,
                    title: month
                  }))}
                  onSelectionChanged={(month) => {
                    setDate((d) => d.month(parseInt(month)));
                  }}
                />
                <ReminderSelect
                  id="day"
                  label={strings.selectDate()}
                  value={`${dayjs(date).date()}`}
                  options={new Array(dayjs(date).daysInMonth())
                    .fill("0")
                    .map((_, day) => ({
                      value: `${day + 1}`,
                      title: `${day + 1}`
                    }))}
                  onSelectionChanged={(day) => {
                    setDate((d) => d.date(parseInt(day)));
                  }}
                  action={CalendarDots}
                />
              </Flex>
            ) : null}
            {mode === Modes.REPEAT && recurringMode === RecurringModes.MONTH ? (
              <>
                <Flex
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    flexDirection: "column",
                    gap: "spacing4"
                  }}
                >
                  <Text
                    sx={{
                      color: "paragraph-secondary",
                      fontSize: "body",
                      lineHeight: 1.2
                    }}
                  >
                    {strings.selectDay()}
                  </Text>
                  <Button
                    ref={monthlyDaysRef}
                    variant="secondary"
                    onClick={() => setShowMonthlyDays(true)}
                    sx={{
                      display: "flex",
                      flex: 1,
                      justifyContent: "space-between",
                      alignItems: "center",
                      borderRadius: "radius2",
                      px: "spacing4",
                      py: "spacing6",
                      bg: "background-secondary",
                      color: "paragraph",
                      fontSize: "body"
                    }}
                  >
                    {selectedDays.length
                      ? strings.daysOfEveryMonth(selectedDays.length)
                      : strings.selectDay()}
                    <CaretDown size={13} color="icon" />
                  </Button>
                </Flex>
                <PopupPresenter
                  isOpen={showMonthlyDays}
                  onClose={() => setShowMonthlyDays(false)}
                  position={{
                    isTargetAbsolute: true,
                    target: monthlyDaysRef.current,
                    location: "below",
                    yOffset: 10
                  }}
                  sx={{
                    width: "307px",
                    px: "spacing3",
                    py: "spacing6",
                    display: "grid",
                    gridTemplateColumns: "repeat(7, 1fr)",
                    rowGap: "spacing6",
                    bg: "background",
                    border: "1px solid",
                    borderColor: "border",
                    borderRadius: "radius2",
                    boxShadow: "0px 5px 20px 0px rgba(0, 0, 0, 0.14)"
                  }}
                >
                  {new Array(31).fill(0).map((_, index) => {
                    const day = index + 1;
                    const selected = selectedDays.includes(day);
                    return (
                      <Button
                        key={day}
                        data-test-id={`day-${day}`}
                        onClick={() => {
                          setSelectedDays((days) => {
                            const clone = days.slice();
                            if (clone.indexOf(day) > -1)
                              clone.splice(clone.indexOf(day), 1);
                            else clone.push(day);
                            return clone;
                          });
                        }}
                        sx={{
                          width: "38.3px",
                          height: "29px",
                          p: 0,
                          borderRadius: "radius1",
                          bg: selected ? "background-selected" : "transparent",
                          color: selected ? "paragraph-selected" : "paragraph",
                          fontSize: "body"
                        }}
                      >
                        {day}
                      </Button>
                    );
                  })}
                </PopupPresenter>
              </>
            ) : null}
            {mode === Modes.REPEAT && recurringMode === RecurringModes.WEEK ? (
              <Flex
                sx={{
                  flex: 1,
                  minWidth: 0,
                  flexDirection: "column",
                  gap: "spacing4"
                }}
              >
                <Text
                  sx={{
                    color: "paragraph-secondary",
                    fontSize: "body",
                    lineHeight: 1.2
                  }}
                >
                  {strings.reminderSelectDays()}
                </Text>
                <Flex sx={{ gap: "spacing3", alignItems: "stretch", flex: 1 }}>
                  {weekDays.map((day) => (
                    <Button
                      key={day}
                      data-test-id={`day-${day}`}
                      onClick={() => {
                        setSelectedDays((days) => {
                          const clone = days.slice();
                          if (clone.indexOf(day) > -1)
                            clone.splice(clone.indexOf(day), 1);
                          else clone.push(day);
                          return clone;
                        });
                      }}
                      sx={{
                        flex: 1,
                        minWidth: 0,
                        height: "auto",
                        border: "1px solid",
                        borderColor: selectedDays.includes(day)
                          ? "transparent"
                          : "border",
                        borderRadius: "radius2",
                        px: "spacing4",
                        py: "spacing4",
                        bg: selectedDays.includes(day)
                          ? "background-selected"
                          : "transparent",
                        color: selectedDays.includes(day)
                          ? "paragraph-selected"
                          : "paragraph",
                        fontSize: "body",
                        fontWeight: selectedDays.includes(day) ? 500 : "body",
                        lineHeight: 1
                      }}
                    >
                      {strings.weekDayNamesShort[day]()[0]}
                    </Button>
                  ))}
                </Flex>
              </Flex>
            ) : null}
            <Field
              id="time"
              label={strings.enterTime()}
              required
              data-test-id="time-input"
              sx={{
                flex: 1,
                alignSelf: "flex-start"
              }}
              rightIcon={Clock}
              placeholder={
                db.settings.getTimeFormat() === "12-hour"
                  ? "hh:mm AM/PM"
                  : "hh:mm"
              }
              styles={{
                input: {
                  height: "45px",
                  fontSize: "body",
                  pr: "spacing10",
                  pl: "spacing4",
                  py: "spacing6"
                }
              }}
              validate={(t) => {
                const format =
                  db.settings.getTimeFormat() === "12-hour"
                    ? "hh:mm a"
                    : "HH:mm";
                const isValid = dayjs(t.toLowerCase(), format, true).isValid();
                setIsReminderDateValid(isValid);
                return isValid;
              }}
              defaultValue={date.format(
                getTimeFormat(db.settings.getTimeFormat())
              )}
              onChange={(e) => setDate((d) => setTimeOnly(e.target.value, d))}
            />
          </Flex>
        </ReminderSection>
        <ReminderSection title={strings.alertMode()}>
          <Flex sx={{ gap: 2 }}>
            {priorities.map((p) => (
              <RadioButton
                key={p.id}
                id={`priority-${p.id}`}
                name="priority"
                testId={`priority-${p.id}`}
                label={strings.reminderNotificationModes(p.title)}
                selected={p.id === priority}
                onSelect={() => setPriority(p.id)}
              />
            ))}
          </Flex>
        </ReminderSection>

        <Box sx={{ my: "spacing7" }}>
          <Text sx={{ color: "paragraph", fontSize: "body" }}>
            {mode === Modes.REPEAT
              ? getReminderRepeatText(
                  recurringMode,
                  selectedDays,
                  date,
                  weekDays
                )
              : strings.reminderStarts(
                  date.format(db.settings.getDateFormat()),
                  date.format(timeFormat())
                )}
          </Text>
        </Box>

        {reminder ? (
          referencedNotes && referencedNotes.status === "fulfilled" ? (
            referencedNotes.value !== null &&
            referencedNotes.value.length > 0 && (
              <Flex
                data-test-id="reminder-note-references"
                sx={{
                  mb: "spacing7",
                  gap: "spacing4",
                  flexDirection: "column"
                }}
              >
                <Text
                  sx={{
                    color: "paragraph-secondary",
                    lineHeight: 1.2,
                    fontSize: "body"
                  }}
                >
                  {strings.noteReference()}
                </Text>
                {referencedNotes.value.map(({ note, color }) => (
                  <NoteItem
                    key={note.id}
                    item={note}
                    color={color}
                    date={note.dateCreated}
                    compact
                    sx={{
                      borderRadius: "radius2",
                      border: "1px solid",
                      borderColor: "border",
                      bg: "background"
                    }}
                  />
                ))}
              </Flex>
            )
          ) : (
            <Skeleton count={1} />
          )
        ) : null}
      </Dialog>
    );
  },
  {
    onBeforeOpen: (props) =>
      props.reminder ? true : checkFeature("activeReminders")
  }
);

type ReminderSectionProps = {
  title: string;
  children: React.ReactNode;
};

function ReminderSection(props: ReminderSectionProps) {
  const { title, children } = props;

  return (
    <Box
      as="fieldset"
      sx={{
        position: "relative",
        mt: "spacing7",
        p: "spacing6",
        border: "1px solid",
        borderColor: "border",
        borderRadius: "radius3"
      }}
    >
      <Text
        as="legend"
        sx={{
          px: "spacing1",
          color: "accent",
          fontSize: "body",
          fontWeight: 500,
          lineHeight: 1.2
        }}
      >
        {title}
      </Text>
      {children}
    </Box>
  );
}

function timeFormat() {
  return getTimeFormat(db.settings.getTimeFormat());
}

const WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;
const WEEK_DAYS_MON = [1, 2, 3, 4, 5, 6, 0] as const;
type WeekDay = (typeof WEEK_DAYS)[number];

export function getWeekDays(weekFormat: string): readonly WeekDay[] {
  return weekFormat === "Sun" ? WEEK_DAYS : WEEK_DAYS_MON;
}

function getMonthNames() {
  const formatter = new Intl.DateTimeFormat(i18n.locale || undefined, {
    month: "long"
  });
  return Array.from({ length: 12 }, (_, month) =>
    formatter.format(new Date(2000, month, 1))
  );
}

export function getReminderRepeatText(
  recurringMode: ValueOf<typeof RecurringModes>,
  selectedDays: number[],
  date: Dayjs,
  weekDays: readonly WeekDay[]
) {
  const time = date.format(timeFormat());

  if (recurringMode === RecurringModes.YEAR) {
    return strings.reminderRepeatStrings.year(
      `${date.format(db.settings.getDateFormat())} at ${time}`
    );
  }

  const repeatsDaily =
    (selectedDays.length === 7 && recurringMode === RecurringModes.WEEK) ||
    (selectedDays.length === 31 && recurringMode === RecurringModes.MONTH) ||
    recurringMode === RecurringModes.DAY;

  if (selectedDays.length === 0 && recurringMode !== RecurringModes.DAY)
    return recurringMode === RecurringModes.WEEK
      ? strings.reminderRepeatStrings.week.selectDays()
      : strings.reminderRepeatStrings.month.selectDays();

  if (repeatsDaily) return strings.reminderRepeatStrings.day(time);

  return strings.reminderRepeatStrings.repeats(
    1,
    recurringMode,
    getSelectedDaysText(selectedDays, recurringMode, weekDays),
    time
  );
}

function getSelectedDaysText(
  selectedDays: number[],
  recurringMode: ValueOf<typeof RecurringModes>,
  weekDays: readonly WeekDay[]
) {
  const isWeekly = recurringMode === RecurringModes.WEEK;
  return [...selectedDays]
    .sort((a, b) =>
      isWeekly
        ? weekDays.indexOf(a as WeekDay) - weekDays.indexOf(b as WeekDay)
        : a - b
    )
    .map((day, index) => {
      const isLast = index === selectedDays.length - 1;
      const isSecondLast = index === selectedDays.length - 2;
      const joinWith = isSecondLast ? " & " : isLast ? "" : ", ";
      return isWeekly
        ? strings.weekDayNamesShort[day as WeekDay]() + joinWith
        : `${day}${nth(day)} ${joinWith}`;
    })
    .join("");
}

function nth(n: number) {
  return (
    ["st", "nd", "rd"][(((((n < 0 ? -n : n) + 90) % 100) - 10) % 10) - 1] ||
    "th"
  );
}

type ReminderSelectProps = {
  label: string;
  id: string;
  options: { value: string; title: string }[];
  value: string;
  action?: typeof CalendarDots;
  onSelectionChanged: (value: string) => void;
};

function ReminderSelect(props: ReminderSelectProps) {
  const { id, label, options, value, action, onSelectionChanged } = props;

  return (
    <Flex
      sx={{
        flex: 1,
        minWidth: 0,
        flexDirection: "column",
        gap: "spacing4"
      }}
    >
      <Label
        htmlFor={id}
        sx={{
          color: "paragraph-secondary",
          fontSize: "body",
          lineHeight: 1.2
        }}
      >
        {label}
      </Label>
      <Select
        variant="filled"
        id={id}
        value={value}
        options={options}
        onChange={onSelectionChanged}
        icon={action}
        fallbackToFirst
      />
    </Flex>
  );
}

type EditReminderDialogProps = { reminderId: string };
export const EditReminderDialog = {
  show: async (props: EditReminderDialogProps) => {
    const reminder = await db.reminders.reminder(props.reminderId);
    if (!reminder) return;
    return AddReminderDialog.show({ reminder });
  }
};
