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

import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React from "react";
import { View, ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Spacing } from "../../../common/design/spacing";
import AppIcon from "../AppIcon";
import { Button } from "../button";
import Heading from "../typography/heading";
import Paragraph from "../typography/paragraph";

type StateIllustrationProps = {
  icon: string;
  type?: "accent" | "error";
  size?: number;
  iconSize?: number;
};

export const StateIllustration = ({
  icon,
  type = "accent",
  size = 148,
  iconSize = 20
}: StateIllustrationProps) => {
  const { colors } = useThemeColors();
  const color = type === "error" ? colors.error.icon : colors.primary.accent;

  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} viewBox="0 0 148 148" fill="none">
        <Circle cx={74} cy={74} r={73} stroke={color} strokeOpacity={0.1} />
        <Circle cx={74} cy={74} r={63} fill={color} fillOpacity={0.05} />
        <Circle cx={74} cy={74} r={50.5} fill={color} fillOpacity={0.05} />
        <Circle cx={74} cy={74} r={38.5} fill={color} fillOpacity={0.06} />
        <Circle cx={74} cy={74} r={25} fill={color} />
      </Svg>
      <View style={{ position: "absolute" }}>
        <AppIcon
          name={icon}
          iconFamily="notesnook"
          size={iconSize}
          color={colors.static.white}
        />
      </View>
    </View>
  );
};

type StateViewProps = {
  title: string;
  description?: string;
  icon?: string;
  type?: "accent" | "error";
  children?: React.ReactNode;
  style?: ViewStyle;
};

export const StateView = ({
  title,
  description,
  icon = "warning-circle",
  type = "accent",
  children,
  style
}: StateViewProps) => {
  return (
    <View
      style={{
        alignItems: "center",
        gap: Spacing.LEVEL_4,
        paddingHorizontal: Spacing.LEVEL_3,
        ...style
      }}
    >
      <StateIllustration icon={icon} type={type} />

      <View
        style={{ alignItems: "center", gap: Spacing.LEVEL_0_6, width: "100%" }}
      >
        <Heading fontSize="XL" style={{ textAlign: "center" }}>
          {title}
        </Heading>
        {description ? (
          <Paragraph
            fontSize="SM"
            lineHeight="120%"
            style={{ textAlign: "center" }}
          >
            {description}
          </Paragraph>
        ) : null}
      </View>

      {children}
    </View>
  );
};

type ErrorStateProps = {
  title: string;
  description?: string;
  onRetry?: () => void;
};

export const ErrorState = ({
  title,
  description,
  onRetry
}: ErrorStateProps) => (
  <StateView
    type="error"
    title={title}
    description={description}
    style={{ flex: 1, justifyContent: "center" }}
  >
    {onRetry ? (
      <Button title={strings.retry()} type="inverted" onPress={onRetry} />
    ) : null}
  </StateView>
);

export default StateView;
