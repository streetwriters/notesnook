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
import { strings } from "@notesnook/intl";
import { Box, Flex, Text } from "@theme-ui/components";
import { CardTitle } from "../../../dialogs/settings/components/card-title";
import { LogMessage, LogsBox } from "./logs-box";

type ImportProgressProps = {
  filesCount?: number;
  notesCount: number;
  currentNote?: string;
  progress?: { total: number; done: number };
  logs: LogMessage[];
};

export function ImportProgress(props: ImportProgressProps) {
  const { filesCount, notesCount, currentNote, progress, logs } = props;

  return (
    <Flex variant="card" data-test-id="import-progress">
      <CardTitle title="Importing notes">
        Please wait while we import your notes.
      </CardTitle>
      <Text sx={{ fontSize: "body", color: "paragraph" }}>
        {filesCount !== undefined
          ? `${filesCount} ${filesCount === 1 ? "file" : "files"} • `
          : ""}
        {strings.foundNotes(notesCount)}
      </Text>
      <Flex sx={{ flexDirection: "column", gap: "spacing3" }}>
        {currentNote ? (
          <Text
            sx={{
              variant: "text.truncate",
              fontSize: "body",
              color: "paragraph-secondary"
            }}
          >
            Importing note: {currentNote}
          </Text>
        ) : null}
        {progress && progress.total > 0 ? (
          <>
            <Box
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-valuenow={progress.done}
              sx={{ bg: "background-secondary", borderRadius: "150px" }}
            >
              <Box
                sx={{
                  bg: "accent",
                  borderRadius: "150px",
                  height: "7px",
                  width: `${Math.min(
                    (progress.done / progress.total) * 100,
                    100
                  )}%`
                }}
              />
            </Box>
            <Text sx={{ fontSize: "body", color: "paragraph-secondary" }}>
              {progress.done} {strings.of()} {progress.total}
            </Text>
          </>
        ) : null}
      </Flex>
      <LogsBox logs={logs} />
    </Flex>
  );
}
