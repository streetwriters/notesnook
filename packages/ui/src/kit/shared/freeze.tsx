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

import * as React from "react";
import type { ComponentType, ReactNode } from "react";

// React 19 has `Activity`; apps/universal/web is on React 18, whose types (and
// runtime) do not, so it is looked up rather than imported by name.
const Activity = (
  React as unknown as {
    Activity?: ComponentType<{
      mode: "hidden" | "visible";
      children?: ReactNode;
    }>;
  }
).Activity;

/**
 * `Freeze` of react-freeze, which apps/universal/web wraps its hidden tabs in: the
 * children stay mounted and keep their state, but are not drawn and do not
 * update while frozen. Written on React's own `Activity`, which does that
 * without suspending. Without `Activity` (React 18) a frozen tree is only
 * hidden.
 */
export function Freeze(props: { freeze: boolean; children?: ReactNode }) {
  if (!Activity)
    return (
      <div style={{ display: props.freeze ? "none" : "contents" }}>
        {props.children}
      </div>
    );
  return (
    <Activity mode={props.freeze ? "hidden" : "visible"}>
      {props.children}
    </Activity>
  );
}
