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

import { forwardRef, useRef } from "react";
import { Text } from "@theme-ui/components";
import { Button, ButtonProps } from "@notesnook/ui";
import { ThemeUIStyleObject } from "@theme-ui/css";
import { Menu } from "../../hooks/use-menu";
import { CaretDownOutline } from "../icons";

type SelectOption = {
  value: string;
  title: string;
  disabled?: boolean;
};

type SelectProps = {
  value?: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  menuPosition?: { align?: "start" | "end"; yOffset?: number };
  menuSx?: ThemeUIStyleObject;
  fallbackToFirst?: boolean;
  placeholder?: string;
  id?: string;
};

export const SelectButton = forwardRef<HTMLButtonElement, ButtonProps>(
  function SelectButton({ children, sx, ...props }, ref) {
    return (
      <Button
        ref={ref}
        variant="new_bordered"
        {...props}
        sx={{
          justifyContent: "space-between",
          alignSelf: "auto",
          paddingInline: "11px",
          ":focus-visible:not(:active)": {
            outline: "none",
            borderColor: "accent"
          },
          ...sx
        }}
      >
        <Text
          as="span"
          sx={{
            variant: "text.truncate",
            fontSize: "inherit",
            fontWeight: "inherit",
            color: "inherit"
          }}
        >
          {children}
        </Text>
        <CaretDownOutline size={16} />
      </Button>
    );
  }
);

export function Select(props: SelectProps) {
  const {
    value,
    options,
    onChange,
    menuPosition,
    menuSx,
    fallbackToFirst,
    placeholder,
    id
  } = props;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const selectedTitle =
    options.find((o) => o.value === value)?.title ??
    (fallbackToFirst ? options[0]?.title : placeholder);

  return (
    <SelectButton
      id={id}
      ref={buttonRef}
      onClick={() => {
        Menu.openMenu(
          options.map((o) => ({
            type: "button",
            key: o.value,
            title: o.title,
            isDisabled: o.disabled,
            isSelected: o.value === value,
            onClick: () => onChange(o.value)
          })),
          {
            position: {
              target: buttonRef.current,
              isTargetAbsolute: true,
              location: "below",
              ...menuPosition
            },
            sx: menuSx
          }
        );
      }}
    >
      {selectedTitle}
    </SelectButton>
  );
}
