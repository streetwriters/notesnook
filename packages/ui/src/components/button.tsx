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

import React from "react";
import {
  Box,
  Button as ThemeUIButton,
  ButtonProps as ThemeUIButtonProps
} from "@theme-ui/components";
import { Theme } from "@notesnook/theme";
import {
  RestrictedColorProps,
  RestrictedSpaceProps,
  RestrictedSxProp
} from "../utils/types.js";

export interface ButtonProps
  extends Omit<
      ThemeUIButtonProps,
      "variant" | "sx" | keyof RestrictedSpaceProps | keyof RestrictedColorProps
    >,
    RestrictedSpaceProps,
    RestrictedColorProps {
  variant?: keyof Theme["buttons"];
  sx?: RestrictedSxProp;
}

export function ButtonLabel(props: React.PropsWithChildren) {
  return (
    <Box
      as="span"
      sx={{
        variant: "text.truncate",
        display: "inline-block",
        maxWidth: "100%"
      }}
    >
      {props.children}
    </Box>
  );
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ children, ...props }, ref) => {
    return (
      <ThemeUIButton ref={ref} {...props}>
        {React.Children.map(children, (child) =>
          (typeof child === "string" && child.trim()) ||
          typeof child === "number" ? (
            <ButtonLabel>{child}</ButtonLabel>
          ) : (
            child
          )
        )}
      </ThemeUIButton>
    );
  }
);
