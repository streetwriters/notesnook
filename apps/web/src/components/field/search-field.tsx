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

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { strings } from "@notesnook/intl";
import { FieldBox, FieldBoxProps, FieldIconButton } from "./field-box";
import { Close, Menu, Search } from "../icons";

export type SearchFieldProps = Omit<
  FieldBoxProps,
  "appearance" | "before" | "after" | "type"
> & {
  onClear?: () => void;
  onMenuClick?: () => void;
};

export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(
  function SearchField(props, ref) {
    const { onClear, onMenuClick, onChange, ...inputProps } = props;
    const inputRef = useRef<HTMLInputElement>(null);
    const [hasValue, setHasValue] = useState(
      !!(inputProps.value ?? inputProps.defaultValue)
    );
    useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);

    return (
      <FieldBox
        {...inputProps}
        ref={inputRef}
        type="search"
        onChange={(e) => {
          setHasValue(!!e.target.value);
          onChange?.(e);
        }}
        before={
          <>
            {onMenuClick && (
              <FieldIconButton
                id="hamburger-menu"
                icon={Menu}
                onClick={onMenuClick}
              />
            )}
            <Search size={15} color="icon" sx={{ flexShrink: 0 }} />
          </>
        }
        after={
          hasValue && onClear ? (
            <FieldIconButton
              icon={Close}
              title={strings.clear()}
              testId={
                inputProps["data-test-id"]
                  ? `${inputProps["data-test-id"]}-clear`
                  : undefined
              }
              onClick={() => {
                if (inputRef.current) inputRef.current.value = "";
                setHasValue(false);
                onClear();
                inputRef.current?.focus();
              }}
            />
          ) : null
        }
      />
    );
  }
);
