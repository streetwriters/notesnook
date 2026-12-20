/*
This file is part of Appojournal, a fork of the Notesnook project
(https://notesnook.com/).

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

import { useState } from "react";
import { Flex, Text } from "@theme-ui/components";
import Dialog from "../components/dialog";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { CloudLock, Plus } from "../components/icons";
import type { OnlineJournal } from "@notesnook/core";
import { JOURNAL_EXTENSION } from "../stores/online-sync-store";
import { ChoiceButton } from "./journal-setup-dialog";

type Props = BaseDialogProps<string | "new" | false> & {
  journals: OnlineJournal[];
  /** Name of the journal open on this device. */
  localName: string;
  /** The device's first journal: default to the account's first journal. */
  isFirstJournal: boolean;
};

/**
 * After signing in: which online journal of the account is the journal open
 * on this device? Its notes are merged with the chosen one.
 */
export const ChooseOnlineJournalDialog = DialogManager.register(
  function ChooseOnlineJournalDialog(props: Props) {
    const { journals, localName, isFirstJournal, onClose } = props;
    const [choice, setChoice] = useState<string>(
      isFirstJournal && journals.some((j) => j.id === "main") ? "main" : "new"
    );

    return (
      <Dialog
        testId="choose-online-journal-dialog"
        isOpen={true}
        title="Which online journal is this?"
        description={`Your account has ${journals.length} journal${
          journals.length === 1 ? "" : "s"
        } online. Choose where "${localName}${JOURNAL_EXTENSION}" goes: its entries are merged with that journal.`}
        onClose={() => onClose(false)}
        positiveButton={{ text: "Continue", onClick: () => onClose(choice) }}
        negativeButton={{ text: "Cancel", onClick: () => onClose(false) }}
      >
        <Flex sx={{ flexDirection: "column", gap: 1 }}>
          {journals.map((j) => (
            <ChoiceButton
              key={j.id}
              id={`online-journal-${j.id}`}
              selected={choice === j.id}
              onClick={() => setChoice(j.id)}
              icon={<CloudLock size={20} />}
              title={j.name + JOURNAL_EXTENSION}
              text={
                j.createdAt
                  ? `Created ${new Date(j.createdAt).toLocaleDateString()}`
                  : "Your first online journal"
              }
            />
          ))}
          <ChoiceButton
            id="online-journal-new"
            selected={choice === "new"}
            onClick={() => setChoice("new")}
            icon={<Plus size={20} />}
            title={`New online journal "${localName}${JOURNAL_EXTENSION}"`}
            text="Keep it separate from the journals already online."
          />
        </Flex>
        <Text variant="subBody" mt={2}>
          Not sure? Pick a new journal: nothing gets mixed.
        </Text>
      </Dialog>
    );
  }
);
