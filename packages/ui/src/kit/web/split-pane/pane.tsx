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

import type { PropsWithChildren } from "react";
import type * as Contract from "../../contracts/layout";
import { KitBox as Box } from "../primitives";

/** The element a `SplitPane` reads a pane's options from; it draws nothing itself. */
export function Pane(_props: Contract.PaneProps): JSX.Element | null {
  return null;
}

/** What the `SplitPane` draws for each `Pane`; it sizes and places it directly. */
export function PaneBody({
  paneRef,
  children,
  className,
  sx,
  id,
  "data-test-id": testId
}: PropsWithChildren<{
  id: string;
  paneRef?: (element: HTMLDivElement | null) => void;
  className?: string;
  sx?: Contract.PaneProps["sx"];
  "data-test-id"?: string;
}>) {
  return (
    <Box
      id={id}
      ref={paneRef as never}
      className={className}
      data-test-id={testId}
      sx={sx}
    >
      {children}
    </Box>
  );
}
