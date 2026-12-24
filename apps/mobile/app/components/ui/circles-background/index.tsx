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

const LARGE_WIDTH = 168;
const LARGE_HEIGHT = 155;

type Ring = { r: number; opacity: number };

const DEFAULT_RINGS: Ring[] = [
  { r: 50, opacity: 0.05 },
  { r: 43.5, opacity: 0.05 },
  { r: 35, opacity: 0.06 },
  { r: 22.5, opacity: 1 }
];

type CirclesBackgroundProps = {
  /** Width & height of the (square) illustration. */
  size?: number;
  /** Radius and opacity of each circle in a 100x100 view box, outermost first. */
  rings?: Ring[];
  /** Fill of the circles, defaults to the accent color. */
  color?: string;
  /**
   * `large` draws the empty-state illustration geometry (168x155 frame,
   * circles 147 / 126 / 101 / 77 and a solid 50 centre) and ignores `size`.
   */
  variant?: "default" | "large";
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
  variant = "default",
  rings = DEFAULT_RINGS,
  color,
  children,
  style
}: CirclesBackgroundProps) => {
  const { colors } = useThemeColors();
  const fill = color || colors.primary.accent;
  const large = variant === "large";
  const width = large ? LARGE_WIDTH : size;
  const height = large ? LARGE_HEIGHT : size;

  return (
    <View
      style={[
        {
          width,
          height,
          alignItems: "center",
          justifyContent: "center"
        },
        style
      ]}
    >
      {large ? (
        <Svg
          width={LARGE_WIDTH}
          height={LARGE_HEIGHT}
          viewBox={`0 0 ${LARGE_WIDTH} ${LARGE_HEIGHT}`}
          fill="none"
        >
          <Circle cx={84} cy={77.5} r={73.5} fill={fill} fillOpacity={0.05} />
          <Circle cx={84} cy={77.5} r={63} fill={fill} fillOpacity={0.05} />
          <Circle cx={84} cy={77.5} r={50.5} fill={fill} fillOpacity={0.05} />
          <Circle cx={84} cy={77.5} r={38.5} fill={fill} fillOpacity={0.06} />
          <Circle cx={84} cy={77.5} r={25} fill={fill} />
        </Svg>
      ) : (
        <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
          {rings.map(({ r, opacity }) => (
            <Circle
              key={r}
              cx={50}
              cy={50}
              r={r}
              fill={fill}
              fillOpacity={opacity}
            />
          ))}
        </Svg>
      )}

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
