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
import { Box, Button, Flex, Text } from "@theme-ui/components";
import Dialog from "../components/dialog";
import Field from "../components/field";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { isLocalAccessRequested } from "../common/start-sign-in-state";
import { useKeyStore } from "../interfaces/key-store";
import {
  DEFAULT_JOURNAL_NAME,
  JOURNAL_EXTENSION,
  useStore as useOnlineSyncStore
} from "../stores/online-sync-store";
import { showOnlineSyncDialog } from "./online-sync-dialog";

type JournalSetupDialogProps = BaseDialogProps<boolean> & {
  /** Only change the name (no local/online choice). */
  renameOnly?: boolean;
};

type Mode = "local" | "online";

/**
 * First-run setup: name the journal and choose where it is kept. Also used
 * to rename the journal from the bar at the top of the app.
 */
export const JournalSetupDialog = DialogManager.register(
  function JournalSetupDialog(props: JournalSetupDialogProps) {
    const { onClose, renameOnly } = props;
    const store = useOnlineSyncStore();
    const [name, setName] = useState(store.journalName || DEFAULT_JOURNAL_NAME);
    const mode: Mode = isLocalAccessRequested() ? "local" : "online";

    const finish = async (chosen: Mode | undefined) => {
      await store.setJournalName(name);
      if (chosen === "local") {
        // Completa la prima nota prima di mostrare l'albero. Un avvio tardivo
        // potrebbe altrimenti sostituire la nota appena scelta dall'utente.
        const { ensureInitialJournalNote } = await import("../common/journal");
        await ensureInitialJournalNote(
          useOnlineSyncStore.getState().journalName || name
        );
      }
      if (chosen === "online") {
        const result = await showOnlineSyncDialog("signup");
        if (result) await useOnlineSyncStore.getState().onSignedIn(result);
        else {
          onClose(false);
          await useKeyStore.getState().relock("switch");
          return;
        }
      }
      onClose(true);
    };

    return (
      <Dialog
        testId="journal-setup-dialog"
        isOpen={true}
        title={renameOnly ? "Rinomina quaderno" : "Configura il tuo quaderno"}
        description={
          renameOnly ? undefined : "Scegli il nome del primo quaderno."
        }
        onClose={async () => {
          onClose(false);
          if (!renameOnly && mode === "online")
            await useKeyStore.getState().relock("switch");
        }}
        positiveButton={{
          text: renameOnly ? "Save" : "Continue",
          onClick: () => finish(renameOnly ? undefined : mode)
        }}
        negativeButton={
          renameOnly
            ? { text: "Cancel", onClick: () => onClose(false) }
            : undefined
        }
      >
        <Flex sx={{ alignItems: "flex-end", gap: 1 }}>
          <Field
            id="journal-name"
            label="Journal name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            onKeyUp={(e) => {
              if (e.key === "Enter") finish(renameOnly ? undefined : mode);
            }}
            sx={{ flex: 1 }}
          />
          <Text sx={{ fontWeight: "bold", pb: "10px" }}>
            {JOURNAL_EXTENSION}
          </Text>
        </Flex>
      </Dialog>
    );
  }
);

export function ChoiceButton(props: {
  id: string;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  icon: JSX.Element;
  title: string;
  text: string;
}) {
  return (
    <Button
      id={props.id}
      type="button"
      variant="secondary"
      role="radio"
      aria-checked={props.selected}
      disabled={props.disabled}
      onClick={props.onClick}
      sx={{
        display: "flex",
        gap: 2,
        alignItems: "flex-start",
        textAlign: "left",
        p: 2,
        border: "2px solid",
        borderColor: props.selected ? "accent" : "border",
        bg: props.selected ? "shade" : "background",
        opacity: props.disabled ? 0.5 : 1
      }}
    >
      <Box sx={{ pt: "2px", flexShrink: 0 }}>{props.icon}</Box>
      <Box>
        <Text sx={{ fontWeight: "bold", display: "block", color: "heading" }}>
          {props.title}
        </Text>
        <Text variant="subBody" sx={{ display: "block", whiteSpace: "normal" }}>
          {props.text}
        </Text>
      </Box>
    </Button>
  );
}
