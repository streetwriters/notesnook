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

import { useThemeColors } from "@notesnook/theme";
import phone from "phone";
import React, { RefObject, useRef, useState } from "react";
import {
  ColorValue,
  findNodeHandle,
  NativeSyntheticEvent,
  TextInput,
  TextInputProps,
  TextInputSubmitEditingEventData,
  TouchableOpacity,
  View,
  ViewStyle
} from "react-native";
import isURL from "validator/lib/isURL";
import { Radius, Spacing } from "../../../common/design/spacing";
import { LineHeightMultipliers } from "../../../common/design/font";
import {
  validateEmail,
  validatePass,
  validateUsername
} from "../../../services/validation";
import { AppFontSize } from "../../../utils/size";
import { IconButton } from "../icon-button";
import Paragraph from "../typography/paragraph";
import { useInputError } from "./input-error-context";
import { IconProps } from "../AppIcon";

interface InputProps extends TextInputProps {
  fwdRef?: RefObject<TextInput | null>;
  validationType?:
    | "password"
    | "email"
    | "confirmPassword"
    | "username"
    | "phonenumber"
    | "url";
  loading?: boolean;
  onSubmit?: (
    event: NativeSyntheticEvent<TextInputSubmitEditingEventData>
  ) => void | undefined;
  onErrorCheck?: (error: boolean) => void;
  errorMessage?: string;
  customColor?: ColorValue;
  customValidator?: () => string;
  marginBottom?: number;
  button?: {
    icon: string;
    iconFamily?: IconProps["iconFamily"];
    color: ColorValue;
    onPress: () => void;
    testID?: string;
    size?: number;
    padding?: number;
    style?: ViewStyle;
  };
  buttons?: React.ReactNode;
  onBlurInput?: () => void;
  fontSize?: number;
  onFocusInput?: () => void;
  marginRight?: number;
  buttonLeft?: React.ReactNode;
  inputStyle?: TextInputProps["style"];
  containerStyle?: ViewStyle;
  wrapperStyle?: ViewStyle;
  flexGrow?: number;
  label?: string;
}

const Input = ({
  fwdRef,
  validationType,
  loading,
  onChangeText,
  onSubmit,
  onErrorCheck,
  errorMessage,
  secureTextEntry,
  customColor,
  customValidator,
  marginBottom = 0,
  button,
  onBlurInput,
  onPress,
  fontSize = AppFontSize.sm,
  onFocusInput,
  buttons,
  marginRight,
  buttonLeft,
  label,
  flexGrow = 1,
  inputStyle = {},
  containerStyle = {},
  wrapperStyle = {},
  ...restProps
}: InputProps) => {
  const { colors, isDark } = useThemeColors();
  const errorCtx = useInputError();
  const internalRef = useRef<TextInput>(null);
  const activeRef = fwdRef ?? internalRef;
  const [error, setError] = useState(false);
  const [focus, setFocus] = useState(false);
  const [secureEntry, setSecureEntry] = useState(true);
  const [showError, setShowError] = useState(false);
  const [errorList, setErrorList] = useState({
    SHORT_PASS: false
  });
  type ErrorKey = keyof typeof errorList;

  const reportError = (message: string | null) => {
    if (!errorCtx) return;
    const nativeId = findNodeHandle(activeRef.current);
    if (nativeId !== null) errorCtx.setError(nativeId, message);
  };
  const color = error
    ? colors.error.border
    : focus
      ? customColor || colors.primary.accent
      : "transparent";

  const validate = async (value: string) => {
    if (!validationType) return;
    if (!value || value?.length === 0) {
      setError(false);
      onErrorCheck && onErrorCheck(false);
      setErrorList({
        SHORT_PASS: true
      });
      return;
    }
    let isValid: boolean | string | undefined = undefined;

    switch (validationType) {
      case "password":
        isValid = validatePass(value);
        break;
      case "email":
        isValid = validateEmail(value);
        break;
      case "username":
        isValid = validateUsername(value);
        break;
      case "confirmPassword":
        isValid = customValidator && value === customValidator();
        break;
      case "url":
        isValid = isURL(value, { allow_underscores: true });
        break;
      case "phonenumber": {
        const result = phone(value, {
          strictDetection: true,
          validateMobilePrefix: true
        });
        isValid = result.isValid;
        if (result.isValid) {
          onChangeText && onChangeText(result.phoneNumber);
        }

        break;
      }
    }

    const hasError = !isValid;
    setError(hasError);
    onErrorCheck && onErrorCheck(hasError);
    reportError(hasError ? (errorMessage ?? null) : null);
  };

  const onChange = (value: string) => {
    onChangeText && onChangeText(value);
    setShowError(false);
    validate(value);
    if (value === "") {
      setError(false);
      setErrorList({
        SHORT_PASS: false
      });
      reportError(null);
    }
  };

  const onBlur = () => {
    setFocus(false);
    if (onBlurInput) {
      onBlurInput();
    }
  };

  const onFocus = () => {
    setFocus(true);
    if (onFocusInput) {
      onFocusInput();
    }
  };

  const style: ViewStyle = {
    borderWidth: 1,
    borderRadius: Radius.XS,
    backgroundColor: colors.secondary.background,
    borderColor: color,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.LEVEL_2,
    minHeight: restProps.multiline ? undefined : Spacing.LEVEL_8,
    ...containerStyle
  };

  const textStyle: TextInputProps["style"] = {
    paddingHorizontal: 0,
    fontSize: fontSize,
    color:
      onPress && loading ? colors.primary.accent : colors.primary.paragraph,
    paddingTop: restProps.multiline ? Spacing.LEVEL_2 : 0,
    paddingBottom: restProps.multiline ? Spacing.LEVEL_2 : 0,
    ...(restProps.multiline
      ? { lineHeight: fontSize * LineHeightMultipliers["130%"] }
      : { alignSelf: "stretch", textAlignVertical: "center" }),
    flexGrow: 1,
    flexShrink: 1,
    fontFamily: "Inter-Regular",
    ...(inputStyle as ViewStyle)
  };

  return (
    <>
      <View
        importantForAccessibility="yes"
        style={{
          marginBottom: marginBottom,
          marginRight: marginRight,
          ...wrapperStyle
        }}
      >
        {label ? (
          <Paragraph
            style={{
              marginBottom: Spacing.LEVEL_1
            }}
            color={colors.secondary.paragraph}
            fontSize="XS"
          >
            {label}
          </Paragraph>
        ) : undefined}
        <TouchableOpacity
          disabled={!loading}
          onPress={onPress}
          activeOpacity={1}
          style={style}
        >
          {buttonLeft && buttonLeft}

          <TextInput
            {...restProps}
            ref={activeRef}
            onLayout={restProps.onLayout}
            editable={!loading && restProps.editable}
            onChangeText={onChange}
            onBlur={onBlur}
            keyboardType={
              validationType === "email"
                ? "email-address"
                : restProps.keyboardType
            }
            importantForAutofill="yes"
            importantForAccessibility="yes"
            keyboardAppearance={isDark ? "dark" : "light"}
            onFocus={onFocus}
            onSubmitEditing={onSubmit}
            style={textStyle}
            secureTextEntry={secureTextEntry && secureEntry}
            placeholderTextColor={
              restProps.placeholderTextColor ?? colors.primary.placeholder
            }
          />

          <View
            style={{
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center"
            }}
          >
            {secureTextEntry && (
              <IconButton
                name={secureEntry ? "eye-closed" : "eye-open"}
                iconFamily="notesnook"
                size={AppFontSize.xl}
                top={Spacing.LEVEL_1}
                bottom={Spacing.LEVEL_1}
                onPress={() => {
                  fwdRef?.current?.blur();
                  setSecureEntry(!secureEntry);
                }}
                style={{
                  width: Spacing.LEVEL_5,
                  marginLeft: Spacing.LEVEL_0
                }}
                color={colors.secondary.icon}
              />
            )}

            {buttons}

            {button && (
              <IconButton
                testID={button.testID}
                name={button.icon}
                iconFamily={button.iconFamily}
                size={button.size || AppFontSize.xl}
                top={Spacing.LEVEL_1}
                bottom={Spacing.LEVEL_1}
                onPress={button.onPress}
                color={button.color}
                padding={button.padding}
                style={button.style}
              />
            )}
          </View>
        </TouchableOpacity>
      </View>
    </>
  );
};

export default Input;
