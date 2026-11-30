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

export { replaceDateTime } from "../../utils/replace-date-time";

/** The textarea's per-target props and style. The native text field sizes
 * itself, and has no spellcheck, direction or wrap attributes. */
export function useTitleBoxHost(
  _id: string,
  _title: string,
  fontFamily: string,
  _spellcheck: boolean
) {
  return {
    props: {},
    sx: {
      m: 0,
      py: 1,
      px: 0,
      fontFamily: fontFamily === "monospace" ? "monospace" : "heading",
      fontSize: 28.8,
      lineHeight: 35,
      fontWeight: "heading",
      width: "100%"
    }
  } as const;
}
