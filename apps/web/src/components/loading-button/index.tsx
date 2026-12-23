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

import { Flex } from "@theme-ui/components";
import { Button, ButtonProps } from "@notesnook/ui";
import React from "react";
import { Loading } from "../icons";

export type LoadingButtonProps = ButtonProps & { loading?: boolean };

/**
 * Keeps the width of its label while loading. The label stays in the DOM
 * so the button doesn't lose its accessible name.
 */
export const LoadingButton = React.forwardRef<
  HTMLButtonElement,
  LoadingButtonProps
>(function LoadingButton({ loading, disabled, children, sx, ...props }, ref) {
  return (
    <Button
      ref={ref}
      {...props}
      disabled={disabled || loading}
      aria-busy={loading}
      sx={{
        position: "relative",
        ...sx,
        ...(loading ? { ":disabled": { opacity: 1, cursor: "default" } } : {})
      }}
    >
      {loading ? (
        <>
          <Flex
            as="span"
            sx={{
              alignItems: "center",
              gap: "inherit",
              minWidth: 0,
              opacity: 0
            }}
          >
            {children}
          </Flex>
          <Flex
            as="span"
            sx={{
              position: "absolute",
              inset: 0,
              alignItems: "center",
              justifyContent: "center"
            }}
          >
            <Loading size={16} color="currentColor" />
          </Flex>
        </>
      ) : (
        children
      )}
    </Button>
  );
});
