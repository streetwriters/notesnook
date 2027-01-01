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

import { Theme, isThemeColor, SchemeColors } from "@notesnook/theme";
import { Flex, FlexProps } from "@theme-ui/components";
import { keyframes, useTheme } from "@emotion/react";

const spin = keyframes({
  from: { transform: "rotate(0deg)" },
  to: { transform: "rotate(360deg)" }
});

export type IconProps = FlexProps & {
  title?: string;
  path: string;
  size?: keyof Theme["iconSizes"] | number | string;
  color?: SchemeColors;
  stroke?: string;
  rotate?: boolean;
  viewBox?: string;
};

export function Icon(props: IconProps) {
  const {
    sx,
    title,
    color = "icon",
    size = 24,
    stroke = "0px",
    rotate,
    path,
    viewBox = "0 0 256 256",
    ...restProps
  } = props;
  const theme = useTheme() as Theme;

  const themedColor =
    theme?.colors && isThemeColor(color, theme.colors)
      ? theme.colors[color]
      : color;
  const themedSize =
    theme?.iconSizes?.[size as keyof Theme["iconSizes"]] ?? size;

  return (
    <Flex
      sx={{
        flexShrink: 0,
        justifyContent: "center",
        alignItems: "center",
        ...(rotate && {
          "& > svg": { animation: `${spin} 2s linear infinite` }
        }),
        ...sx
      }}
      {...restProps}
    >
      <svg
        className="icon"
        viewBox={viewBox}
        role={title ? "img" : "presentation"}
        style={{
          width: themedSize,
          height: themedSize,
          fill: themedColor,
          stroke: themedColor,
          strokeWidth: stroke
        }}
      >
        {title && <title>{title}</title>}
        <path d={path} />
      </svg>
    </Flex>
  );
}
