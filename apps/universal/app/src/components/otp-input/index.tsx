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

import { useCallback, useEffect, useRef } from "react";
import {
  Flex,
  Input,
  type UIClipboardEvent,
  type UIInputElement,
  type UIKeyboardEvent
} from "@notesnook/ui-kit";
import { enterDigits, eraseDigit, pasteDigits } from "./model";

type OtpInputProps = {
  length?: number;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  disabled?: boolean;
  type?: "number" | "text";
};

export function OtpInput({
  length = 6,
  value,
  onChange,
  autoFocus = true,
  disabled = false
}: OtpInputProps) {
  const inputRefs = useRef<(UIInputElement | null)[]>([]);

  useEffect(() => {
    inputRefs.current = inputRefs.current.slice(0, length);
  }, [length]);

  useEffect(() => {
    if (autoFocus && inputRefs.current[0]) {
      inputRefs.current[0].focus();
    }
  }, [autoFocus]);

  const handleChange = useCallback(
    (index: number, text: string) => {
      const entered = enterDigits(value, length, index, text);
      if (!entered) return;
      onChange(entered.value);
      inputRefs.current[entered.focus]?.focus();
    },
    [value, length, onChange]
  );

  const handleKeyDown = useCallback(
    (index: number, e: UIKeyboardEvent) => {
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        const erased = eraseDigit(value, length, index);
        if (erased.value !== value) onChange(erased.value);
        if (erased.focus !== index) inputRefs.current[erased.focus]?.focus();
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (index > 0) inputRefs.current[index - 1]?.focus();
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (index < length - 1) inputRefs.current[index + 1]?.focus();
        return;
      }

      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        return;
      }
    },
    [value, length, onChange]
  );

  const handlePaste = useCallback(
    (e: UIClipboardEvent) => {
      e.preventDefault();
      onChange(pasteDigits(value, length, e.clipboardData.getData("text")));
    },
    [value, length, onChange]
  );

  return (
    <Flex
      sx={{
        flexDirection: "row",
        gap: 15,
        justifyContent: "flex-start",
        width: "100%"
      }}
    >
      {Array.from({ length }, (_, index) => (
        <Input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          data-test-id={`otp-input-${index}`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          value={value[index] || ""}
          disabled={disabled}
          selectTextOnFocus
          onChange={({ target: { value: text } }) => handleChange(index, text)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={index === 0 ? handlePaste : undefined}
          sx={{
            width: 45,
            height: 45,
            textAlign: "center",
            fontSize: "md",
            fontWeight: 500,
            color: "heading",
            bg: "background",
            borderRadius: "radius1",
            border: "1px solid",
            borderColor: "border",
            p: 0,
            outline: "none",
            ":focus": {
              borderColor: "accent",
              boxShadow: "0 0 0 1px var(--accent)"
            }
          }}
        />
      ))}
      <Input name="code" type="hidden" value={value} />
    </Flex>
  );
}
