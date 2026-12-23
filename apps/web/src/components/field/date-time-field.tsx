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

import { useRef, useState } from "react";
import dayjs from "dayjs";
import { getFormattedDate } from "@notesnook/common";
import { getTimeFormat } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { PopupPresenter } from "@notesnook/ui";
import Field, { FieldProps } from ".";
import { CalendarDots, Clock } from "../icons";
import { DayPicker } from "../day-picker";
import { db } from "../../common/db";
import { useStore as useThemeStore } from "../../stores/theme-store";

type DateTimeFieldProps = Omit<
  FieldProps,
  | "value"
  | "defaultValue"
  | "onChange"
  | "icon"
  | "iconButton"
  | "textButton"
  | "type"
> & {
  value: dayjs.Dayjs;
  onChange: (value: dayjs.Dayjs) => void;
  onValidityChange?: (isValid: boolean) => void;
};

export type DateFieldProps = DateTimeFieldProps & {
  minDate?: Date;
  maxDate?: Date;
};

export function DateField(props: DateFieldProps) {
  const { value, onChange, onValidityChange, minDate, maxDate, ...rest } =
    props;
  const format = db.settings.getDateFormat();
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [isValid, setIsValid] = useState(true);
  const [showCalendar, setShowCalendar] = useState(false);
  const theme = useThemeStore((store) => store.colorScheme);

  const update = (text: string) => {
    const date = dayjs(text, format, true);
    const valid = date.isValid();
    setIsValid(valid);
    onValidityChange?.(valid);
    if (valid)
      onChange(value.year(date.year()).month(date.month()).date(date.date()));
  };

  return (
    <>
      <Field
        {...rest}
        ref={inputRef}
        boxRef={boxRef}
        placeholder={format}
        aria-invalid={!isValid || undefined}
        defaultValue={value.format(format)}
        onChange={(e) => update(e.target.value)}
        iconButton={{
          icon: CalendarDots,
          title: strings.selectDate(),
          onClick: () => setShowCalendar((show) => !show)
        }}
      />
      <PopupPresenter
        isOpen={showCalendar}
        onClose={() => setShowCalendar(false)}
        position={{
          isTargetAbsolute: true,
          target: boxRef.current,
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
          selected={value.toDate()}
          minDate={minDate}
          maxDate={maxDate}
          onSelect={(day) => {
            if (!day) return;
            const text = getFormattedDate(day, "date");
            if (inputRef.current) inputRef.current.value = text;
            update(text);
            setShowCalendar(false);
          }}
        />
      </PopupPresenter>
    </>
  );
}

export function TimeField(props: DateTimeFieldProps) {
  const { value, onChange, onValidityChange, ...rest } = props;
  const is12Hour = db.settings.getTimeFormat() === "12-hour";
  const format = getTimeFormat(db.settings.getTimeFormat());
  const [isValid, setIsValid] = useState(true);

  return (
    <Field
      {...rest}
      placeholder={is12Hour ? "hh:mm AM/PM" : "hh:mm"}
      aria-invalid={!isValid || undefined}
      defaultValue={value.format(format)}
      icon={Clock}
      onChange={(e) => {
        const time = dayjs(
          e.target.value.toLowerCase(),
          is12Hour ? "hh:mm a" : "HH:mm",
          true
        );
        const valid = time.isValid();
        setIsValid(valid);
        onValidityChange?.(valid);
        if (valid) onChange(value.hour(time.hour()).minute(time.minute()));
      }}
    />
  );
}
