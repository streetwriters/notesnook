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
import React, { useRef } from "react";
import {
  ColorValue,
  GestureResponderEvent,
  TextStyle,
  useWindowDimensions
} from "react-native";
import { Radius } from "../../../common/design/spacing";
import { hexToRGBA, RGB_Linear_Shade } from "../../../utils/colors";
import { AppFontSize } from "../../../utils/size";
import NativeTooltip from "../../../utils/tooltip";
import AppIcon, { IconProps } from "../AppIcon";
import { Pressable, PressableProps } from "../pressable";
export interface IconButtonProps extends PressableProps {
  name: string;
  color?: ColorValue;
  size?: number;
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
  disabled?: boolean;
  tooltipText?: string;
  tooltipPosition?: number;
  iconStyle?: TextStyle;
  iconProps?: IconProps;
  iconFamily?: IconProps["iconFamily"];
  padding?: number;
}

export const IconButton = ({
  onPress,
  name,
  color,
  style,
  size = AppFontSize.xxl,
  iconStyle = {},
  left = 4,
  right = 4,
  top = 4,
  bottom = 4,
  onLongPress,
  tooltipText,
  type = "plain",
  fwdRef,
  iconProps,
  tooltipPosition = NativeTooltip.POSITIONS.TOP,
  iconFamily,
  padding,
  ...restProps
}: IconButtonProps) => {
  const { colors } = useThemeColors();
  const localRef = useRef(null);
  const { fontScale } = useWindowDimensions();
  const growFactor = 1 + (fontScale - 1) / 10;

  const _onLongPress = (event: GestureResponderEvent) => {
    if (onLongPress) {
      onLongPress(event);
      return;
    }
    if (tooltipText) {
      NativeTooltip.show(
        {
          target: fwdRef?.current || localRef.current
        },
        tooltipText,
        tooltipPosition
      );
    }
  };

  return (
    <Pressable
      {...restProps}
      fwdRef={fwdRef || localRef}
      onPress={onPress}
      hitSlop={{ top: top, left: left, right: right, bottom: bottom }}
      onLongPress={_onLongPress}
      type={type}
      style={{
        justifyContent: "center",
        alignItems: "center",
        ...(padding === undefined
          ? { width: size, height: size }
          : { width: "auto", padding, borderRadius: Radius.XXS }),
        ...style
      }}
    >
      <AppIcon
        {...iconProps}
        name={name}
        iconFamily={iconFamily}
        style={iconStyle as any}
        allowFontScaling
        color={
          restProps.disabled
            ? RGB_Linear_Shade(-0.05, hexToRGBA(colors.secondary.background))
            : colors.static[color as never] || color || colors.primary.icon
        }
        size={size}
      />
    </Pressable>
  );
};
