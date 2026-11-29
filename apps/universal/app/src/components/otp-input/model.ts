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

// What typing and pasting do to the digits of a one-time code, apart from the
// boxes that show them.

/** The digits of `value` as one string per box. */
export function boxes(value: string, length: number) {
  return Array.from({ length }, (_, i) => value[i] || "");
}

/**
 * The code after `text` was entered in box `index`: one digit replaces the
 * box's, several (a paste, an autofill) fill the boxes from `index` on.
 * `focus` is the box to move to.
 */
export function enterDigits(
  value: string,
  length: number,
  index: number,
  text: string
): { value: string; focus: number } | undefined {
  let digits = text.replace(/\D/g, "");
  // Typing into a box that is already filled leaves its old digit in the text.
  const previous = value[index];
  if (previous && digits.length === 2 && digits.includes(previous))
    digits = digits.replace(previous, "");
  if (!digits) return undefined;

  const next = boxes(value, length);
  if (digits.length > 1) {
    for (let i = index; i < length && i - index < digits.length; i++)
      next[i] = digits[i - index];
    return {
      value: next.join(""),
      focus: Math.min(length - 1, index + digits.length)
    };
  }

  next[index] = digits;
  return { value: next.join(""), focus: Math.min(length - 1, index + 1) };
}

/** The code after `text` was pasted: it fills the boxes from the first one. */
export function pasteDigits(value: string, length: number, text: string) {
  const pasted = text.replace(/\D/g, "");
  return Array.from({ length }, (_, i) => pasted[i] || value[i] || "").join("");
}

/** The code after Backspace or Delete in box `index`, and the box to focus. */
export function eraseDigit(value: string, length: number, index: number) {
  const next = boxes(value, length);
  if (next[index]) {
    next[index] = "";
    return { value: next.join(""), focus: index };
  }
  if (index > 0) {
    next[index - 1] = "";
    return { value: next.join(""), focus: index - 1 };
  }
  return { value: next.join(""), focus: index };
}
