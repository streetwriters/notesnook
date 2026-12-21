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
import React from "react";
import { View, ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";

type CirclesBackgroundProps = {
  /** Width & height of the (square) illustration. */
  size?: number;
  /** Centered content, usually an `AppIcon`. */
  children?: React.ReactNode;
  style?: ViewStyle;
};

/**
 * A reusable concentric-circles illustration with an empty center slot.
 * Pass any icon/content via `children` to render it centered on the accent
 * circle. Adapts to light/dark themes.
 */
export const CirclesBackground = ({
  size = 100,
  children,
  style
}: CirclesBackgroundProps) => {
  const { colors } = useThemeColors();
  const accent = colors.primary.accent;

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center"
        },
        style
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
        <Circle cx={50} cy={50} r={50} fill={accent} fillOpacity={0.05} />
        <Circle cx={50} cy={50} r={43.5} fill={accent} fillOpacity={0.05} />
        <Circle cx={50} cy={50} r={35} fill={accent} fillOpacity={0.06} />
        <Circle cx={50} cy={50} r={22.5} fill={accent} />
      </Svg>

      {children ? (
        <View
          style={{
            position: "absolute",
            alignItems: "center",
            justifyContent: "center"
          }}
        >
          {children}
        </View>
      ) : null}
    </View>
  );
};

export default CirclesBackground;
