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
import { Flex } from "@theme-ui/components";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { useState } from "react";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import Dialog from "../components/dialog";
import { DateField, TimeField } from "../components/field/date-time-field";
import { store as noteStore } from "../stores/note-store";
import { showToast } from "../utils/toast";

dayjs.extend(customParseFormat);

type EditNoteCreationDateDialogProps = BaseDialogProps<boolean> & {
  noteId: string;
  dateCreated: number;
  dateEdited: number;
};

export const EditNoteCreationDateDialog = DialogManager.register(
  function EditNoteCreationDateDialog({
    noteId,
    dateCreated,
    dateEdited,
    onClose
  }: EditNoteCreationDateDialogProps) {
    const [date, setDate] = useState<dayjs.Dayjs>(dayjs(dateCreated));

    return (
      <Dialog
        isOpen
        testId="edit-note-creation-date-dialog"
        onClose={() => {
          onClose(false);
        }}
        title={strings.editCreationDate()}
        description={`${strings.creationDateCannotBeAfterLastEditedDate()}`}
        negativeButton={{
          text: strings.cancel(),
          onClick: () => {
            onClose(false);
          }
        }}
        positiveButton={{
          text: strings.save(),
          onClick: async () => {
            try {
              if (dateEdited && date.isAfter(dayjs(dateEdited), "minute")) {
                showToast(
                  "error",
                  strings.creationDateCannotBeAfterLastEditedDate()
                );
                return;
              }

              await noteStore.get().updateDateCreated(noteId, date.valueOf());
              onClose(false);
            } catch (error) {
              showToast(
                "error",
                "Failed to update creation date: " + (error as Error).message
              );
            }
          }
        }}
      >
        <Flex
          sx={{
            gap: 2,
            flexDirection: "column",
            mt: "spacing6",
            mb: "spacing7"
          }}
        >
          <DateField
            id="date-created"
            label={strings.date()}
            required
            data-test-id="date-created-input"
            value={date}
            maxDate={new Date(dateEdited)}
            onChange={setDate}
          />
          <TimeField
            id="time-created"
            label={strings.time()}
            required
            data-test-id="time-created-input"
            value={date}
            onChange={setDate}
          />
        </Flex>
      </Dialog>
    );
  }
);
