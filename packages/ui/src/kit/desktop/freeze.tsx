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

import type { ReactNode } from "react";
import { Activity } from "react";

/**
 * `Freeze` on desktop, which runs React 19: React's own `Activity` keeps the
 * hidden children mounted with their state, without drawing them or applying
 * their updates while hidden. The web's Freeze (react-freeze) has the same
 * contract.
 */
export function Freeze(props: { freeze: boolean; children?: ReactNode }) {
  return (
    <Activity mode={props.freeze ? "hidden" : "visible"}>
      {props.children}
    </Activity>
  );
}
