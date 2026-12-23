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

import { forwardRef, useId } from "react";
import { Flex, Textarea, TextareaProps } from "@notesnook/ui";
import {
  FIELD_INPUT_STYLE,
  FieldFrame,
  FieldLayoutSx,
  getFieldBoxStyle
} from "./field-box";

export type TextAreaFieldProps = Omit<TextareaProps, "sx" | "variant"> & {
  label?: string;
  description?: string;
  error?: string;
  "data-test-id"?: string;
  sx?: FieldLayoutSx;
};

export const TextAreaField = forwardRef<
  HTMLTextAreaElement,
  TextAreaFieldProps
>(function TextAreaField(props, ref) {
  const { label, description, error, sx, id, disabled, ...textareaProps } =
    props;
  const errorId = useId();
  const invalid = !!error || !!textareaProps["aria-invalid"];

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
      <Flex sx={getFieldBoxStyle({ invalid, disabled })}>
        <Textarea
          {...textareaProps}
          ref={ref}
          id={id}
          variant="clean"
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={error ? errorId : textareaProps["aria-describedby"]}
          sx={{
            ...FIELD_INPUT_STYLE,
            minHeight: 120,
            resize: "vertical",
            cursor: disabled ? "not-allowed" : undefined
          }}
        />
      </Flex>
    </FieldFrame>
  );
});
