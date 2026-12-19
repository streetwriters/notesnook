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

import { forwardRef, ReactNode, Ref } from "react";
import {
  Button,
  Flex,
  InputProps,
  Input,
  Label,
  Text,
  RestrictedSxProp
} from "@notesnook/ui";
import { Icon, Loading } from "../icons";
import { useStore as useThemeStore } from "../../stores/theme-store";
import { AuthErrorText } from "../error-text";

export type FieldLayoutSx = Partial<
  Pick<
    RestrictedSxProp,
    | "m"
    | "mt"
    | "mb"
    | "mx"
    | "my"
    | "ml"
    | "mr"
    | "width"
    | "maxWidth"
    | "flex"
    | "flexShrink"
    | "alignSelf"
  >
>;
type FieldBoxAppearance = "filled" | "outlined";

export type FieldBoxProps = Omit<InputProps, "sx" | "variant" | "size"> & {
  appearance?: FieldBoxAppearance;
  invalid?: boolean;
  before?: ReactNode;
  after?: ReactNode;
  boxRef?: Ref<HTMLDivElement>;
  "data-test-id"?: string;
  sx?: FieldLayoutSx;
};

const BOX_STYLE: RestrictedSxProp = {
  alignItems: "center",
  gap: "spacing4",
  px: "spacing4",
  py: "spacing4",
  borderRadius: "radius2",
  ":hover": { outline: "1px solid var(--border)", outlineOffset: "-1px" },
  ":focus-within": { outline: "1px solid var(--accent)", outlineOffset: "-1px" }
};

const BOX_APPEARANCE_STYLES: Record<FieldBoxAppearance, RestrictedSxProp> = {
  filled: { bg: "background-secondary" },
  outlined: {
    paddingBlock: 0,
    paddingInlineStart: "13px",
    paddingInlineEnd: 0,
    bg: "transparent",
    outline: "1px solid var(--border)",
    outlineOffset: "-1px"
  }
};

const BOX_INVALID_STYLE: RestrictedSxProp = {
  outline: "1px solid var(--border-error)",
  outlineOffset: "-1px",
  ":hover, :focus-within": { outline: "1px solid var(--border-error)" }
};

const BOX_DISABLED_STYLE: RestrictedSxProp = {
  bg: "background-disabled",
  outline: "1px solid var(--border)",
  outlineOffset: "-1px",
  cursor: "not-allowed"
};

export const FIELD_INPUT_STYLE: RestrictedSxProp = {
  flex: 1,
  minWidth: 0,
  paddingBlock: 0,
  paddingInline: 0,
  border: 0,
  borderRadius: 0,
  outline: "none",
  bg: "transparent",
  color: "paragraph",
  fontSize: "xs",
  ":hover:not(:focus)": { outline: "none" },
  ":focus": { outline: "none" },
  "::placeholder": { color: "placeholder" }
};

const SINGLE_LINE_INPUT_STYLE: RestrictedSxProp = { height: 20 };

export function getFieldBoxStyle(options: {
  appearance?: FieldBoxAppearance;
  invalid?: boolean;
  disabled?: boolean;
}): RestrictedSxProp {
  const { appearance = "filled", invalid, disabled } = options;
  return {
    ...BOX_STYLE,
    ...BOX_APPEARANCE_STYLES[appearance],
    ...(invalid ? BOX_INVALID_STYLE : undefined),
    ...(disabled ? BOX_DISABLED_STYLE : undefined)
  };
}

export const FieldBox = forwardRef<HTMLInputElement, FieldBoxProps>(
  function FieldBox(props, ref) {
    const {
      appearance,
      invalid,
      before,
      after,
      boxRef,
      disabled,
      sx,
      ...inputProps
    } = props;
    const colorScheme = useThemeStore((state) => state.colorScheme);

    return (
      <Flex
        ref={boxRef}
        sx={{
          ...getFieldBoxStyle({ appearance, invalid, disabled }),
          ...sx
        }}
      >
        {before}
        <Input
          {...inputProps}
          ref={ref}
          variant="clean"
          disabled={disabled}
          aria-invalid={invalid || undefined}
          sx={{
            ...FIELD_INPUT_STYLE,
            ...SINGLE_LINE_INPUT_STYLE,
            cursor: disabled ? "not-allowed" : undefined,
            colorScheme
          }}
        />
        {after}
      </Flex>
    );
  }
);

export type FieldIconButtonProps = {
  icon: Icon;
  title?: string;
  onClick?: () => void;
  disabled?: boolean;
  id?: string;
  testId?: string;
};

export function FieldIconButton(props: FieldIconButtonProps) {
  const { icon: ButtonIcon, title, onClick, disabled, id, testId } = props;
  return (
    <Button
      id={id}
      type="button"
      variant="secondary"
      title={title}
      aria-label={title}
      data-test-id={testId}
      onClick={onClick}
      disabled={disabled}
      sx={{
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: 22,
        height: 22,
        marginBlock: "-3.5px",
        paddingBlock: 0,
        paddingInline: 0,
        bg: "transparent",
        borderRadius: "radius1",
        ":hover:not(:disabled)": { bg: "hover" }
      }}
    >
      <ButtonIcon size={15} color="icon" />
    </Button>
  );
}

export type FieldTextButtonProps = {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  testId?: string;
};

export function FieldTextButton(props: FieldTextButtonProps) {
  const { label, onClick, disabled, loading, testId } = props;
  return (
    <Button
      type="button"
      variant="secondary"
      data-test-id={testId}
      onClick={onClick}
      disabled={disabled || loading}
      sx={{
        flexShrink: 0,
        paddingBlock: 0,
        paddingInline: 0,
        bg: "transparent",
        color: "accent",
        fontSize: "sm",
        fontWeight: "bold",
        ":hover:not(:disabled)": { bg: "transparent" }
      }}
    >
      {loading ? <Loading size={15} /> : label}
    </Button>
  );
}

type FieldFrameProps = {
  id?: string;
  label?: string;
  description?: string;
  error?: string;
  errorId: string;
  disabled?: boolean;
  sx?: FieldLayoutSx;
  children: ReactNode;
};

export function FieldFrame(props: FieldFrameProps) {
  const { id, label, description, error, errorId, disabled, sx, children } =
    props;
  return (
    <Flex
      sx={{
        flexDirection: "column",
        gap: "spacing4",
        opacity: disabled ? 0.7 : 1,
        ...sx
      }}
    >
      {label && (
        <Label
          htmlFor={id}
          sx={{
            fontFamily: "body",
            flexDirection: "column",
            fontSize: "xs",
            color: "paragraph-secondary"
          }}
        >
          {label}{" "}
          {description && (
            <Text
              as="span"
              sx={{ fontSize: "xs", color: "paragraph-secondary" }}
            >
              {description}
            </Text>
          )}
        </Label>
      )}
      {children}
      <AuthErrorText id={errorId} error={error} />
    </Flex>
  );
}
