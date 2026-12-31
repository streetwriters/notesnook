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

import { Flex, Text } from "@theme-ui/components";
import { alpha } from "@theme-ui/color";
import { Button } from "@notesnook/ui";
import { getFormattedDate } from "@notesnook/common";
import { strings } from "@notesnook/intl";

type VersionHeaderProps = {
  title: string;
  isNewer: boolean;
  dateEdited: number;
  onKeep?: () => void;
};
export function VersionHeader(props: VersionHeaderProps) {
  const { title, isNewer, dateEdited, onKeep } = props;

  return (
    <Flex
      sx={{
        flexShrink: 0,
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "spacing4",
        px: "spacing8",
        py: "spacing5",
        borderBottom: "1px solid var(--border)"
      }}
    >
      <Flex sx={{ flexDirection: "column", gap: "spacing2", minWidth: 0 }}>
        <Flex sx={{ alignItems: "center", gap: "spacing3" }}>
          <Text
            sx={{
              fontSize: "heading",
              fontWeight: 600,
              lineHeight: "20px",
              color: "heading"
            }}
          >
            {title}
          </Text>
          {isNewer ? (
            <Text
              data-test-id="newer-label"
              sx={{
                px: "spacing3",
                py: "2px",
                borderRadius: "radius4",
                bg: alpha("accent", 0.1),
                fontSize: "caption",
                fontWeight: 500,
                color: "accent"
              }}
            >
              Newer
            </Text>
          ) : null}
        </Flex>
        <Text variant="body" sx={{ fontSize: "body", color: "paragraph" }}>
          {strings.lastEdited()} {getFormattedDate(dateEdited)}
        </Text>
      </Flex>
      {onKeep ? (
        <Button
          variant="new_accent"
          data-test-id="keep-version"
          sx={{ flexShrink: 0 }}
          onClick={onKeep}
        >
          {strings.keepThisVersion()}
        </Button>
      ) : null}
    </Flex>
  );
}
