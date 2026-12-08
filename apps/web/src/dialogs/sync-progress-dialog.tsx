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

import { useEffect } from "react";
import { Box, Flex, Text } from "@theme-ui/components";
import { keyframes } from "@emotion/react";
import Dialog from "../components/dialog";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { useStore as useAppStore } from "../stores/app-store";

const slide = keyframes({
  from: { left: "-40%" },
  to: { left: "100%" }
});

export const SyncProgressDialog = DialogManager.register(
  function SyncProgressDialog(props: BaseDialogProps<void>) {
    const { onClose } = props;
    const syncStatus = useAppStore((store) => store.syncStatus);

    useEffect(() => {
      let started = useAppStore.getState().isSyncing();
      let startTimeout = 0;

      const close = () => {
        clearTimeout(startTimeout);
        unsubscribe();
        onClose();
      };
      const unsubscribe = useAppStore.subscribe(
        (store) => store.syncStatus.key,
        (key) => {
          if (key === "syncing") started = true;
          else if (started) close();
        }
      );

      startTimeout = setTimeout(() => {
        if (!started) close();
      }, 5000) as unknown as number;

      return () => {
        clearTimeout(startTimeout);
        unsubscribe();
      };
    }, [onClose]);

    const progressText =
      syncStatus.key === "syncing" && syncStatus.progress
        ? `${syncStatus.type === "upload" ? "Uploading" : "Downloading"} ${
            syncStatus.progress
          }`
        : undefined;

    return (
      <Dialog
        isOpen={true}
        testId="sync-progress-dialog"
        width={445}
        title="Syncing your data"
        description="Please wait while we sync all your data."
        onClose={() => {}}
      >
        <Flex
          sx={{
            flexDirection: "column",
            gap: "spacing3",
            mt: "spacing7",
            mb: "spacing7"
          }}
        >
          <Box
            role="progressbar"
            sx={{
              position: "relative",
              overflow: "hidden",
              height: "7px",
              borderRadius: "150px",
              bg: "background-secondary"
            }}
          >
            <Box
              sx={{
                position: "absolute",
                top: 0,
                bottom: 0,
                width: "40%",
                borderRadius: "150px",
                bg: "accent",
                animation: `${slide} 1.2s ease-in-out infinite`
              }}
            />
          </Box>
          {progressText && (
            <Text
              sx={{
                fontSize: "xs",
                lineHeight: 1,
                color: "paragraph-secondary"
              }}
            >
              {progressText}
            </Text>
          )}
        </Flex>
      </Dialog>
    );
  }
);
