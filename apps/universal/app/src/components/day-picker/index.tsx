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

import { useDatePicker } from "@rehookify/datepicker";
import { Button, Flex, Select, Text, type SxProp } from "@notesnook/ui-kit";
import { useState } from "react";
import { CaretLeft, CaretRight } from "../icons";

type DayPickerProps = {
  selected: Date;
  minDate?: Date;
  maxDate?: Date;
  onSelect: (date: Date) => void;
  sx?: SxProp;
};
export function DayPicker(props: DayPickerProps) {
  const { selected, sx, maxDate, minDate, onSelect } = props;
  const [selectedDates, onDatesChange] = useState<Date[]>([selected]);

  const {
    data: { weekDays, months, years, calendars },
    propGetters: { dayButton, addOffset, subtractOffset, setOffset }
  } = useDatePicker({
    selectedDates,
    onDatesChange: (dates) => {
      onDatesChange(dates);
      onSelect?.(dates[0]);
    },
    dates: {
      maxDate,
      minDate
    },
    years: {
      /**
       * When minDate and maxDate are provided, we switch to "fluid" mode and calculate the number of years in a way that all valid years are visible.
       *
       * When not provided, use default mode and numberOfYears.
       */
      numberOfYears:
        minDate && maxDate
          ? Math.max(
              Math.abs(maxDate.getFullYear() - selected.getFullYear()) + 1,
              Math.abs(selected.getFullYear() - minDate.getFullYear()) + 1
            ) * 2
          : 99,
      mode: minDate && maxDate ? "fluid" : "decade"
    },
    calendar: {
      startDay: 0
    }
  });

  const { month, year, days } = calendars[0];
  // A calendar is drawn in rows of seven days (a CSS grid exists only on the web).
  const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, week) =>
    days.slice(week * 7, week * 7 + 7)
  );

  const currentMonthDate = months.find((m) => m.month === month)?.$date;
  const isNextMonthBeyondMax =
    maxDate && currentMonthDate
      ? new Date(
          currentMonthDate.getFullYear(),
          currentMonthDate.getMonth() + 1,
          1
        ) > stripTime(maxDate)
      : false;
  const isPrevMonthBeforeMin =
    minDate && currentMonthDate
      ? new Date(
          currentMonthDate.getFullYear(),
          currentMonthDate.getMonth(),
          1
        ) <= stripTime(minDate)
      : false;

  return (
    <Flex
      sx={{ flexDirection: "column", ...sx } as never}
    >
      <Flex
        sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}
      >
        <Flex sx={{ alignItems: "center", justifyContent: "start", gap: 1 }}>
          <Button
            variant="icon"
            sx={{ p: 0 }}
            {...props_(
              subtractOffset({ months: 1 }, { disabled: isPrevMonthBeforeMin })
            )}
          >
            <CaretLeft />
          </Button>
          <Select
            sx={SELECT_SX}
            value={month}
            onChange={(e) => {
              const option = months.find((m) => m.month === e.target.value);
              if (!option) return;
              pressed(setOffset(clampDate(option.$date, minDate, maxDate)));
            }}
          >
            {months.map((month) => (
              <option
                key={month.month + year}
                value={month.month}
                disabled={month.disabled}
              >
                {month.month}
              </option>
            ))}
          </Select>
          <Select
            sx={YEAR_SELECT_SX}
            value={year}
            onChange={(e) => {
              const option = years.find((y) => String(y.year) === e.target.value);
              if (!option) return;
              pressed(setOffset(clampDate(option.$date, minDate, maxDate)));
            }}
          >
            {years.map((year) => (
              <option key={year.year} value={year.year} disabled={year.disabled}>
                {year.year}
              </option>
            ))}
          </Select>
        </Flex>
        <Button
          variant="icon"
          sx={{ p: 0 }}
          {...props_(addOffset({ months: 1 }, { disabled: isNextMonthBeyondMax }))}
        >
          <CaretRight />
        </Button>
      </Flex>
      <Flex sx={{ flexDirection: "row", gap: 1, mt: 2 }}>
        {weekDays.map((day) => (
          <Text
            variant="body"
            key={day}
            sx={{ flex: 1, fontWeight: "bold", textAlign: "center" }}
          >
            {day}
          </Text>
        ))}
      </Flex>
      <Flex sx={{ flexDirection: "column", mt: 2 }}>
        {weeks.map((week, index) => (
          <Flex key={index} sx={{ flexDirection: "row" }}>
            {week.map((day) => (
              <Flex key={day.$date.toString()} sx={{ flex: 1 }}>
                <Button
                  variant="icon"
                  data-test-id={`day-${dateKey(day.$date)}`}
                  sx={{
                    p: 0,
                    m: 0,
                    borderRadius: 100,
                    height: 35,
                    width: 35,
                    alignItems: "center",
                    justifyContent: "center",
                    bg: day.selected ? "background-selected" : "transparent",
                    border: day.selected
                      ? "1px solid var(--border-selected)"
                      : "none"
                  }}
                  {...props_(dayButton(day))}
                >
                  <Text
                    variant="body"
                    sx={{
                      fontWeight: day.now ? "bold" : "normal",
                      color: day.now
                        ? "accent"
                        : day.selected
                        ? "accent-selected"
                        : day.inCurrentMonth
                        ? "paragraph"
                        : "paragraph-secondary",
                      textAlign: "center"
                    }}
                  >
                    {day.day}
                  </Text>
                </Button>
              </Flex>
            ))}
          </Flex>
        ))}
      </Flex>
    </Flex>
  );
}

const SELECT_SX = {
  bg: "background-secondary",
  outline: "none",
  border: "1px solid",
  borderColor: "border-secondary",
  borderRadius: "5px",
  color: "paragraph",
  p: "5px",
  pr: "20px",
  height: "auto",
  fontSize: "13.33px",
  overflow: "hidden",
  flexShrink: 0
} as never;

// A year needs room for four digits next to the arrow.
const YEAR_SELECT_SX = { ...(SELECT_SX as object), minWidth: "70px" } as never;

// The props rehookify returns for a button, in the shape the kit's Button takes.
function props_(props: object) {
  return props as Record<string, never>;
}

// Runs the handler rehookify returns for choosing a date; it ignores the event.
function pressed(props: { onClick?: (event: never) => void }) {
  props.onClick?.(undefined as never);
}

function dateKey(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function clampDate(d: Date, minDate?: Date, maxDate?: Date) {
  /**
   * Strip time for accurate comparison
   */
  const normalizedMaxDate = maxDate ? stripTime(maxDate) : null;
  const normalizedMinDate = minDate ? stripTime(minDate) : null;

  if (normalizedMaxDate && d > normalizedMaxDate) {
    return normalizedMaxDate;
  }
  if (normalizedMinDate && d < normalizedMinDate) {
    return normalizedMinDate;
  }

  return d;
}

function stripTime(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
