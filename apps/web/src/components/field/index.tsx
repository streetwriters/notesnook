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

import { forwardRef, useId, useRef, useState } from "react";
import { Button, Flex, Text, InputProps, Input, Label } from "@notesnook/ui";
import { ThemeUIStyleObject } from "@theme-ui/css";
import { PasswordVisible, PasswordInvisible, Close, Icon } from "../icons";
import { useStore as useThemeStore } from "../../stores/theme-store";
import { AuthErrorText } from "../error-text";

type Action = {
  id?: string;
  testId?: string;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  icon?: Icon;
  component?: JSX.Element;
  hidden?: boolean;
  sx?: ThemeUIStyleObject;
};
export type FieldProps = InputProps & {
  label?: string;
  helpText?: string;
  error?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  ["data-test-id"]?: string;
  validate?: (text: string) => boolean;
  styles?: {
    input?: ThemeUIStyleObject;
    label?: ThemeUIStyleObject;
    helpText?: ThemeUIStyleObject;
  };
  action?: Action;
  rightActions?: Action[];
  leftActions?: Action[];
  leftIcon?: Icon;
  rightIcon?: Icon;
  clearable?: boolean;
};

const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  props,
  ref
) {
  const {
    label,
    styles,
    helpText,
    error,
    action,
    sx,
    id,
    type,
    inputRef,
    validate,
    disabled,
    leftIcon: LeftIcon,
    rightIcon: RightIcon,
    clearable,
    ...inputProps
  } = props;
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const colorScheme = useThemeStore((state) => state.colorScheme);
  const [isValid, setIsValid] = useState(true);
  const errorId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [hasText, setHasText] = useState(!!inputProps.defaultValue);
  const isClearVisible =
    clearable &&
    (inputProps.value === undefined ? hasText : !!inputProps.value);
  const rightActions = props.rightActions
    ? props.rightActions.filter((a) => !a.hidden)
    : action && !action.hidden
    ? [action]
    : isClearVisible
    ? [
        {
          icon: Close,
          testId: "clear-field",
          onClick: () => {
            const element = containerRef.current?.querySelector("input");
            if (!element) return;
            Object.getOwnPropertyDescriptor(
              HTMLInputElement.prototype,
              "value"
            )?.set?.call(element, "");
            element.dispatchEvent(new Event("input", { bubbles: true }));
            element.focus();
          }
        }
      ]
    : [];
  const leftActions = props.leftActions
    ? props.leftActions.filter((a) => !a.hidden)
    : [];

  return (
    <Flex
      sx={{
        opacity: disabled ? 0.6 : 1,
        gap: "spacing4",
        ...sx,
        flexDirection: "column"
      }}
    >
      {label && (
        <Label
          htmlFor={id}
          sx={{
            fontFamily: "body",
            flexDirection: "column",
            fontSize: "body",
            color: "paragraph-secondary",
            ...styles?.label
          }}
        >
          {label}{" "}
          {helpText && (
            <Text
              variant="subBody"
              as="span"
              sx={{
                fontWeight: "normal",
                ...styles?.helpText
              }}
            >
              {helpText}
            </Text>
          )}
        </Label>
      )}

      <Flex ref={containerRef} sx={{ position: "relative", flex: 1 }}>
        <Input
          {...inputProps}
          variant={
            isValid && !error
              ? inputProps.variant || "new_input"
              : "new_input_error"
          }
          aria-invalid={error ? true : inputProps["aria-invalid"]}
          aria-describedby={error ? errorId : inputProps["aria-describedby"]}
          ref={ref || inputRef}
          id={id}
          type={isPasswordVisible ? "text" : type || "text"}
          sx={{
            flex: 1,
            ...(inputProps.as === "textarea"
              ? { height: "100px", paddingBlock: "11px", resize: "vertical" }
              : {}),
            ...(LeftIcon || leftActions.length > 0
              ? { paddingLeft: "35px" }
              : {}),
            ...(RightIcon || type === "password" || rightActions.length > 0
              ? { paddingRight: "35px" }
              : {}),
            ...styles?.input,
            pointerEvents: disabled ? "none" : "all",
            colorScheme
          }}
          onChange={(e) => {
            setHasText(!!e.target.value);
            const isValid = !validate || validate(e.target.value);
            setIsValid(isValid);
            if (isValid && inputProps.onChange) inputProps.onChange(e);
          }}
        />
        {LeftIcon && (
          <LeftIcon
            size={16}
            color="icon"
            sx={{
              left: "spacing5",
              pointerEvents: "none",
              position: "absolute",
              top: "50%",
              transform: "translateY(-50%)",
              zIndex: 1
            }}
          />
        )}
        {RightIcon && (
          <RightIcon
            size={16}
            color="icon"
            sx={{
              right: "spacing5",
              pointerEvents: "none",
              position: "absolute",
              top: "50%",
              transform: "translateY(-50%)",
              zIndex: 1
            }}
          />
        )}
        {type === "password" && (
          <Flex
            onClick={() => setIsPasswordVisible((s) => !s)}
            variant="rowCenter"
            sx={{
              position: "absolute",
              right: 0,
              top: 0,
              bottom: 0,
              paddingInline: "11px",
              border: "1px solid transparent",
              backgroundClip: "padding-box",
              cursor: "pointer",
              borderTopRightRadius: "radius2",
              borderBottomRightRadius: "radius2",
              ":hover": { bg: "hover" }
            }}
          >
            {isPasswordVisible ? (
              <PasswordVisible size={16} color="icon" />
            ) : (
              <PasswordInvisible size={16} color="icon" />
            )}
          </Flex>
        )}

        {leftActions.length > 0 ? (
          <Flex
            sx={{
              position: "absolute",
              top: 0,
              left: 0,
              height: "100%",
              border: "1px solid transparent",
              borderTopLeftRadius: "radius2",
              borderBottomLeftRadius: "radius2",
              overflow: "hidden"
            }}
          >
            {leftActions.map((action) => (
              <Button
                id={action.id}
                key={action.testId}
                type="button"
                variant={"secondary"}
                data-test-id={action.testId}
                onClick={action.onClick}
                sx={{
                  p: 0,
                  paddingInline: "11px",
                  height: "100%",
                  bg: "transparent",
                  borderRadius: 0,
                  margin: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  ...action.sx
                }}
                disabled={action.disabled}
              >
                {action.component ? (
                  action.component
                ) : action.icon ? (
                  <action.icon size={16} color="icon" />
                ) : null}
              </Button>
            ))}
          </Flex>
        ) : null}
        {rightActions.length > 0 ? (
          <Flex
            className="rightActions"
            sx={{
              position: "absolute",
              top: 0,
              right: 0,
              height: "100%",
              border: "1px solid transparent",
              borderTopRightRadius: "radius2",
              borderBottomRightRadius: "radius2",
              overflow: "hidden"
            }}
          >
            {rightActions.map((action) => (
              <Button
                id={action.id}
                key={action.testId}
                type="button"
                variant={"secondary"}
                data-test-id={action.testId}
                onClick={action.onClick}
                sx={{
                  p: 0,
                  paddingInline: "11px",
                  height: "100%",
                  bg: "transparent",
                  borderRadius: 0,
                  margin: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  ...action.sx
                }}
                disabled={action.disabled}
              >
                {action.component ? (
                  action.component
                ) : action.icon ? (
                  <action.icon size={16} color="icon" />
                ) : null}
              </Button>
            ))}
          </Flex>
        ) : null}
      </Flex>
      <AuthErrorText id={errorId} error={error} />
    </Flex>
  );
});

export default Field;
