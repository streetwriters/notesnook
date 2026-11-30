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

import { useCallback, useEffect, useState } from "react";
import { Box, Flex, Text, type UIDragEvent } from "@notesnook/ui-kit";
import { strings } from "@notesnook/intl";
import { files as platformFiles, keyboard } from "@platform";
import { Attachment } from "../icons";
import { useEditorManager } from "./manager";
import { AttachFilesDialog } from "../../dialogs/attach-files-dialog";
import { logger } from "../../utils/logger";
import { showToast } from "../../utils/toast";

function hasFiles(event: UIDragEvent) {
  const data = event.dataTransfer;
  return (
    !!data && (data.files?.length > 0 || data.types?.some((a) => a === "Files"))
  );
}

/**
 * Dropping files on the editor attaches them. Spread `rootProps` on the
 * element around the editor, and render `overlay` inside it: files dragged
 * over the root show the overlay, which takes the drop.
 */
export function useFileDrop() {
  const [visible, setVisible] = useState(false);
  const hide = useCallback(() => setVisible(false), []);

  const rootProps = {
    onDragEnter: (event: UIDragEvent) => {
      if (hasFiles(event)) setVisible(true);
    },
    // Not a key handler: on desktop a key handler on the root takes the keys
    // (and the clicks) of everything inside it.
  };

  // Escape closes the overlay, wherever the focus is.
  useEffect(() => {
    if (!visible) return;
    return keyboard.register(["escape"], hide, { allowInTextInput: true });
  }, [visible, hide]);

  const allowDrop = (event: UIDragEvent) => {
    if (!hasFiles(event)) return;
    event.dataTransfer.dropEffect = "copy";
    event.preventDefault();
  };

  const overlay = (
    <Box
      data-test-id="drag-overlay"
      id="drag-overlay"
      sx={{
        position: "absolute",
        width: "100%",
        height: "100%",
        bg: "backdrop",
        zIndex: 3,
        alignItems: "center",
        justifyContent: "center",
        display: visible ? "flex" : "none"
      }}
      onDragEnter={allowDrop}
      onDragOver={allowDrop}
      onDragLeave={hide}
      onClick={hide}
      onDrop={async (event) => {
        hide();
        try {
          const { activeEditorId } = useEditorManager.getState();
          if (!event.dataTransfer.files?.length || !activeEditorId) return;

          event.preventDefault();
          await AttachFilesDialog.show({
            files: Array.from(event.dataTransfer.files).map((file) =>
              platformFiles.fromDropped(file)
            ),
            onDone: (attachments) => {
              const editor = useEditorManager
                .getState()
                .getEditor(activeEditorId)?.editor;
              if (!editor) return;
              editor.attachFiles(...attachments);
            }
          });
        } catch (e) {
          logger.error(e as Error, "Failed to attach file from drag and drop");
          showToast("error", strings.failedToAttachFile());
        }
      }}
    >
      <Flex
        sx={{
          border: "2px dashed var(--border)",
          borderRadius: "default",
          p: 70,
          flexDirection: "column",
          pointerEvents: "none"
        }}
      >
        <Attachment size={72} />
        <Text variant={"heading"} sx={{ color: "icon", mt: 2 }}>
          {strings.dropFilesToAttach()}
        </Text>
      </Flex>
    </Box>
  );

  return { rootProps, overlay };
}
