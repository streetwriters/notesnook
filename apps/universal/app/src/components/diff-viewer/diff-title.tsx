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

import { Text } from "@notesnook/ui-kit";
import { diffTitle } from "./title-diff";

const CHANGE_COLORS = {
  inserted: "rgba(46, 160, 67, 0.4)",
  deleted: "rgba(248, 81, 73, 0.4)"
} as const;

/** A note's title, with what changed since `oldTitle` highlighted. */
export function DiffTitle(props: { oldTitle?: string; title: string }) {
  const { oldTitle, title } = props;
  return (
    <Text
      variant="heading"
      data-test-id="diff-title"
      sx={{
        flexShrink: 0,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        textAlign: "center",
        paddingTop: 10
      }}
    >
      {oldTitle
        ? diffTitle(oldTitle, title).map((segment, index) =>
            segment.change ? (
              <Text
                as="span"
                key={index}
                sx={{ bg: CHANGE_COLORS[segment.change] }}
              >
                {segment.text}
              </Text>
            ) : (
              segment.text
            )
          )
        : title}
    </Text>
  );
}
