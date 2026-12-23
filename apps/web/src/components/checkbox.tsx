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

import { Box } from "@theme-ui/components";
import {
  Checkbox as CheckboxIcon,
  CheckboxIntermediate,
  CheckboxUnchecked
} from "./icons";

const CHECKBOX_SIZE = 16;

type CheckboxProps = {
  checked: boolean;
  indeterminate?: boolean;
  onToggle?: (
    event:
      | React.MouseEvent<HTMLDivElement>
      | React.KeyboardEvent<HTMLDivElement>
  ) => void;
  "aria-label": string;
  "data-test-id"?: string;
};

export function Checkbox(props: CheckboxProps) {
  const {
    checked,
    indeterminate,
    onToggle,
    "aria-label": ariaLabel,
    "data-test-id": dataTestId
  } = props;

  const Icon = checked
    ? CheckboxIcon
    : indeterminate
    ? CheckboxIntermediate
    : CheckboxUnchecked;

  return (
    <Icon
      role="checkbox"
      aria-checked={indeterminate && !checked ? "mixed" : checked}
      aria-label={ariaLabel}
      tabIndex={0}
      data-test-id={dataTestId}
      onClick={(event) => {
        if (!onToggle) return;

        event.stopPropagation();
        onToggle(event);
      }}
      onKeyDown={(event) => {
        if (!onToggle) return;

        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          onToggle(event);
        }
      }}
      size={CHECKBOX_SIZE}
      color={checked || indeterminate ? "accent" : "icon-secondary"}
      sx={{
        cursor: "pointer",
        borderRadius: "radius0",
        ":focus-visible": {
          outline: "2px solid",
          outlineColor: "accent"
        }
      }}
    />
  );
}

/**
 * A native checkbox for use inside forms & labels.
 */
export function CheckboxInput(
  props: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">
) {
  return (
    <Box
      sx={{
        position: "relative",
        flexShrink: 0,
        width: CHECKBOX_SIZE,
        height: CHECKBOX_SIZE,
        borderRadius: "radius0",
        ".checked, input:checked ~ .unchecked": { display: "none" },
        "input:checked ~ .checked": { display: "flex" },
        ":has(input:focus-visible)": {
          outline: "2px solid",
          outlineColor: "accent"
        }
      }}
    >
      <input
        {...props}
        type="checkbox"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          margin: 0,
          opacity: 0,
          cursor: "pointer"
        }}
      />
      <CheckboxUnchecked
        className="unchecked"
        size={CHECKBOX_SIZE}
        color="icon-secondary"
      />
      <CheckboxIcon className="checked" size={CHECKBOX_SIZE} color="accent" />
    </Box>
  );
}
