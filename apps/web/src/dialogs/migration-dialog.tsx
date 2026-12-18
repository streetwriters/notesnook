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

import { EVENTS } from "@notesnook/core";
import { Flex, Text } from "@theme-ui/components";
import { useCallback, useEffect, useState } from "react";
import { createBackup } from "../common";
import { db } from "../common/db";
import { TaskManager } from "../common/task-manager";
import Dialog from "../components/dialog";
import { Warning } from "../components/icons";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { strings } from "@notesnook/intl";

type MigrationProgressEvent = {
  collection: string;
  total: number;
  current: number;
};

export type MigrationDialogProps = BaseDialogProps<boolean>;
export const MigrationDialog = DialogManager.register(function MigrationDialog(
  props: MigrationDialogProps
) {
  const [error, setError] = useState<Error>();
  const [isProcessing, setIsProcessing] = useState(false);

  const startMigration = useCallback(async () => {
    setIsProcessing(true);

    await createBackup();

    await TaskManager.startTask({
      type: "modal",
      title: strings.applyingChanges(),
      subtitle: strings.thisMayTakeAWhile(),
      action: async (task) => {
        db.eventManager.subscribe(
          EVENTS.migrationProgress,
          ({ collection, total, current }: MigrationProgressEvent) => {
            task({
              text: strings.processingCollection(collection),
              current,
              total
            });
          }
        );
        task({ text: strings.processing() });
        try {
          await db.migrations.migrate();

          props.onClose(true);
        } catch (e) {
          console.error(e);
          if (e instanceof Error) setError(e);
        }
      }
    });
  }, [props]);

  useEffect(() => {
    if (IS_DESKTOP_APP) {
      (async () => {
        await startMigration();
      })();
    }
  }, [startMigration]);

  if (error) {
    return (
      <Dialog
        isOpen={true}
        width="474px"
        title={strings.migrationFailed()}
        description={""}
        positiveButton={{
          text: strings.tryAgain(),
          onClick: startMigration
        }}
      >
        <Flex
          sx={{
            flexDirection: "column",
            gap: "spacing4",
            mt: "spacing4",
            mb: "spacing7"
          }}
        >
          <Flex
            sx={{
              bg: "background-error",
              px: "spacing3",
              py: "spacing2",
              gap: "spacing3",
              borderRadius: "radius2",
              alignItems: "flex-start",
              maxHeight: 300,
              overflowY: "auto"
            }}
          >
            <Warning size={16} color="icon-error" sx={{ flexShrink: 0 }} />
            <Text
              className="selectable"
              sx={{
                flex: 1,
                fontSize: "xs",
                fontWeight: 400,
                lineHeight: 1.35,
                color: "paragraph-error",
                whiteSpace: "pre-wrap",
                overflowWrap: "break-word"
              }}
            >
              {error.name}: {error.message}
              <br />
              {error.stack}
            </Text>
          </Flex>
          <Text
            as="p"
            sx={{
              fontSize: "sm",
              lineHeight: 1.4,
              color: "paragraph",
              "& a": { color: "accent", textDecoration: "underline" }
            }}
          >
            {strings.migrationErrorNotice()[0]}{" "}
            <a href="https://discord.com/invite/zQBK97EE22">Discord</a>{" "}
            {strings.migrationErrorNotice()[1]}{" "}
            <a href="mailto:support@streetwriters.co">
              support@streetwriters.co
            </a>
          </Text>
        </Flex>
      </Dialog>
    );
  }

  if (IS_DESKTOP_APP || isProcessing) return null;

  return (
    <Dialog
      width="474px"
      isOpen={true}
      title={strings.migrationSaveBackup()}
      description={strings.migrationSaveBackupDesc()}
      positiveButton={{
        text: strings.saveAndContinue(),
        onClick: startMigration
      }}
    >
      <Flex sx={{ mb: "spacing7" }} />
    </Dialog>
  );
});
