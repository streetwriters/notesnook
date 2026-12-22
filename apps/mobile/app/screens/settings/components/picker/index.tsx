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
import React, { useRef, useState } from "react";
import { View } from "react-native";
import { Menu, MenuItem } from "react-native-material-menu";
import Icon from "react-native-vector-icons/MaterialCommunityIcons";
import { Dialog } from "../../../../components/dialog";
import { Pressable } from "../../../../components/ui/pressable";
import Paragraph from "../../../../components/ui/typography/paragraph";
import { getColorLinearShade } from "../../../../utils/colors";
import { AppFontSize, defaultBorderRadius } from "../../../../utils/size";
import { verifyUser } from "../../verify-user";
import AppIcon from "../../../../components/ui/AppIcon";
import { Radius, Spacing } from "../../../../common/design/spacing";

type PickerType = "menu" | "buttons";

interface PickerOptions<T, B = any> {
  getValue: () => B;
  updateValue: (item: T) => Promise<void>;
  formatValue: (item: T) => any;
  compareValue: (current: B, item: T) => boolean;
  getItemKey: (item: T) => string;
  options: T[];
  isFeatureAvailable: () => Promise<boolean>;
  isOptionAvailable: (item: T) => Promise<boolean>;
  requiresVerification?: () => boolean;
  onVerify?: () => Promise<boolean>;
  pickerType?: PickerType;
  compact?: boolean;
}

export function SettingsPicker<T>({
  getValue,
  updateValue,
  formatValue,
  compareValue,
  options,
  getItemKey,
  isFeatureAvailable,
  isOptionAvailable,
  requiresVerification = () => false,
  onVerify,
  pickerType = "buttons",
  compact
}: PickerOptions<T>) {
  const { colors, isDark } = useThemeColors("contextMenu");
  const menuRef = useRef<any>(null);
  const [width, setWidth] = useState(0);
  const [currentValue, setCurrentValue] = useState(getValue());

  const onChange = async (item: T) => {
    if ((await isFeatureAvailable()) && (await isOptionAvailable(item))) {
      menuRef.current?.hide();
      await updateValue(item);
      setCurrentValue(getValue());
      return;
    }

    menuRef.current?.hide();
    await updateValue(item);
    setCurrentValue(getValue());
  };

  return (
    <View
      onLayout={(event) => {
        setWidth(event.nativeEvent.layout.width);
      }}
      style={{
        width: "100%"
      }}
    >
      {pickerType === "buttons" ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
            gap: compact ? Spacing.LEVEL_2 : Spacing.LEVEL_1
          }}
        >
          {options.map((item) => {
            const selected = compareValue(currentValue, item);
            return (
              <Pressable
                key={`option-${getItemKey(item)}`}
                type={selected ? "selected" : "transparent"}
                onPress={() => {
                  onChange(item);
                }}
                style={{
                  width: "auto",
                  flexDirection: "row",
                  gap: Spacing.LEVEL_0_6,
                  padding: compact ? Spacing.LEVEL_1 : Spacing.LEVEL_2,
                  borderRadius: Radius.XS,
                  borderWidth: 1,
                  borderColor: selected
                    ? colors.selected.accent
                    : colors.secondary.border
                }}
              >
                {selected ? (
                  <AppIcon
                    name="check"
                    iconFamily="notesnook"
                    size={14}
                    color={colors.selected.accent}
                  />
                ) : null}
                <Paragraph
                  fontSize={compact ? "XS" : "SM"}
                  lineHeight={compact ? "120%" : "100%"}
                  fontFamily={
                    selected ? "SEMI_BOLD" : compact ? "REGULAR" : "MEDIUM"
                  }
                  color={
                    selected ? colors.selected.accent : colors.primary.paragraph
                  }
                >
                  {formatValue(item)}
                </Paragraph>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {pickerType === "menu" ? (
        <Menu
          ref={menuRef}
          animationDuration={200}
          style={{
            borderRadius: defaultBorderRadius,
            backgroundColor: colors.primary.background,
            width: width,
            marginTop: 60,
            overflow: "hidden",
            borderWidth: 0.7,
            borderColor: getColorLinearShade(
              colors.primary.background,
              0.07,
              isDark
            )
          }}
          onRequestClose={() => {
            menuRef.current?.hide();
          }}
          anchor={
            <Pressable
              onPress={async () => {
                if (
                  (onVerify && !(await onVerify())) ||
                  !(await isFeatureAvailable())
                )
                  return;
                menuRef.current?.show();
              }}
              type="secondary"
              style={{
                flexDirection: "row",
                alignItems: "center",
                width: "100%",
                justifyContent: "space-between",
                paddingVertical: Spacing.LEVEL_2,
                paddingHorizontal: Spacing.LEVEL_3
              }}
            >
              <Paragraph>{formatValue(currentValue)}</Paragraph>
              <Icon
                color={colors.primary.icon}
                name="menu-down"
                size={AppFontSize.md}
              />
            </Pressable>
          }
        >
          <Dialog context="local" />

          {options.map((item) => (
            <MenuItem
              key={getItemKey(item)}
              onPress={async () => {
                if (requiresVerification?.()) {
                  verifyUser("local", () => {
                    onChange(item);
                  });
                } else {
                  onChange(item);
                }
              }}
              pressColor={colors.primary.hover}
              style={{
                backgroundColor: compareValue(currentValue, item)
                  ? colors.selected.background
                  : "transparent",
                width: "100%",
                maxWidth: width
              }}
              textStyle={{
                fontSize: AppFontSize.sm,
                fontFamily: "Inter-Regular",
                color: compareValue(currentValue, item)
                  ? colors.primary.accent
                  : colors.primary.paragraph
              }}
            >
              {formatValue(item)}
            </MenuItem>
          ))}
        </Menu>
      ) : null}
    </View>
  );
}

export function createSettingsPicker<T, B>(props: PickerOptions<T, B>) {
  const Selector = () => {
    return <SettingsPicker {...props} />;
  };
  return Selector;
}
