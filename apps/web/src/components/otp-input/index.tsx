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
  useCallback,
  useId,
  useRef,
  useEffect,
  KeyboardEvent,
  ClipboardEvent
} from "react";
import { Flex, Input } from "@notesnook/ui";
import { ThemeUIStyleObject } from "@theme-ui/css";
import { AuthErrorText } from "../error-text";

type OtpInputProps = {
  length?: number;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  disabled?: boolean;
  error?: string;
  type?: "number" | "text";
  sx?: ThemeUIStyleObject;
};

export function OtpInput({
  length = 6,
  value,
  onChange,
  autoFocus = true,
  disabled = false,
  error,
  sx
}: OtpInputProps) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const errorId = useId();

  useEffect(() => {
    inputRefs.current = inputRefs.current.slice(0, length);
  }, [length]);

  useEffect(() => {
    if (autoFocus && inputRefs.current[0]) {
      inputRefs.current[0].focus();
    }
  }, [autoFocus]);

  const handleChange = useCallback(
    (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
      const char = e.target.value.replace(/\D/g, "").slice(-1);
      if (!char) return;

      const newValue = Array.from({ length }, (_, i) => value[i] || "");
      newValue[index] = char;
      onChange(newValue.join(""));

      if (index < length - 1) {
        const next = inputRefs.current[index + 1];
        if (next) next.focus();
      }
    },
    [value, length, onChange]
  );

  const handleKeyDown = useCallback(
    (index: number, e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        const newValue = Array.from({ length }, (_, i) => value[i] || "");
        if (newValue[index]) {
          newValue[index] = "";
          onChange(newValue.join(""));
        } else if (index > 0) {
          newValue[index - 1] = "";
          onChange(newValue.join(""));
          const prev = inputRefs.current[index - 1];
          if (prev) prev.focus();
        }
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (index > 0) {
          inputRefs.current[index - 1]?.focus();
        }
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (index < length - 1) {
          inputRefs.current[index + 1]?.focus();
        }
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
    (e: ClipboardEvent<HTMLInputElement>) => {
      e.preventDefault();
      const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
      const newValue = Array.from(
        { length },
        (_, i) => pasted[i] || value[i] || ""
      );
      onChange(newValue.join(""));
    },
    [length, onChange, value]
  );

  return (
    <Flex
      sx={{
        flexDirection: "column",
        gap: "spacing4",
        width: "100%",
        opacity: disabled ? 0.6 : 1,
        ...sx
      }}
    >
      <Flex sx={{ gap: "spacing4" }}>
        {Array.from({ length }, (_, index) => (
          <Input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={1}
            autoComplete="one-time-code"
            value={value[index] || ""}
            disabled={disabled}
            onChange={(e) => handleChange(index, e)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            onPaste={index === 0 ? handlePaste : undefined}
            onFocus={(e) => e.target.select()}
            variant={error ? "new_input_error" : "new_input"}
            aria-invalid={!!error}
            aria-describedby={error ? errorId : undefined}
            sx={{
              width: 40,
              flexShrink: 0,
              p: 0,
              textAlign: "center",
              fontWeight: 500,
              bg: "transparent",
              ...(error ? {} : { borderColor: "border" }),
              "-moz-appearance": "textfield",
              "::-webkit-inner-spin-button": {
                "-webkit-appearance": "none"
              },
              "::-webkit-outer-spin-button": {
                "-webkit-appearance": "none"
              }
            }}
          />
        ))}
      </Flex>
      <input name="code" type="hidden" value={value} onChange={() => {}} />
      <AuthErrorText id={errorId} error={error} />
    </Flex>
  );
}
