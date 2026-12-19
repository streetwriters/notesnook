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

import { forwardRef, Ref, useId, useState } from "react";
import { PasswordVisible, PasswordInvisible, Icon } from "../icons";
import {
  FieldBox,
  FieldBoxProps,
  FieldFrame,
  FieldIconButton,
  FieldIconButtonProps,
  FieldLayoutSx,
  FieldTextButton,
  FieldTextButtonProps
} from "./field-box";

export type FieldProps = Omit<
  FieldBoxProps,
  "appearance" | "invalid" | "before" | "after" | "boxRef" | "sx"
> & {
  label?: string;
  description?: string;
  error?: string;
  icon?: Icon;
  iconButton?: FieldIconButtonProps;
  textButton?: FieldTextButtonProps;
  boxRef?: Ref<HTMLDivElement>;
  sx?: FieldLayoutSx;
};

const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  props,
  ref
) {
  const {
    label,
    description,
    error,
    icon: TrailingIcon,
    iconButton,
    textButton,
    sx,
    id,
    type,
    disabled,
    ...boxProps
  } = props;
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const errorId = useId();
  const isPassword = type === "password";

  return (
    <FieldFrame
      id={id}
      label={label}
      description={description}
      error={error}
      errorId={errorId}
      disabled={disabled}
      sx={sx}
    >
      <FieldBox
        {...boxProps}
        ref={ref}
        id={id}
        disabled={disabled}
        type={isPassword && isPasswordVisible ? "text" : type}
        invalid={!!error || !!boxProps["aria-invalid"]}
        aria-describedby={error ? errorId : boxProps["aria-describedby"]}
        after={
          <>
            {textButton && <FieldTextButton {...textButton} />}
            {iconButton && <FieldIconButton {...iconButton} />}
            {isPassword && (
              <FieldIconButton
                icon={isPasswordVisible ? PasswordVisible : PasswordInvisible}
                testId="password-visibility-toggle"
                onClick={() => setIsPasswordVisible((visible) => !visible)}
              />
            )}
            {TrailingIcon && (
              <TrailingIcon size={15} color="icon" sx={{ flexShrink: 0 }} />
            )}
          </>
        }
      />
    </FieldFrame>
  );
});

export default Field;
