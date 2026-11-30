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
import type { EditorAttachment } from "@notesnook/ui-kit";
import type { EditorHostActions } from "@notesnook/ui-kit/contracts/editor";
import type { PickedFile } from "@platform/files";
import { db } from "../../common/db";
import {
  previewImageAttachment,
  saveAttachment
} from "../../common/attachments";
import { AttachFilesDialog } from "../../dialogs/attach-files-dialog";
import { ConfirmDialog } from "../../dialogs/confirm";
import { NoteLinkingDialog } from "../../dialogs/note-linking-dialog";
import { useStore as useUserStore } from "../../stores/user-store";
import { logger } from "../../utils/logger";
import { showToast } from "../../utils/toast";
import { useEditorManager } from "./manager";
import { insertAttachments } from "./picker";
import { previewDocument } from "./preview-document";

/** Puts attachments into the session's editor, once it exists. */
export function attachToEditor(sessionId: string) {
  return (attachments: EditorAttachment[]) =>
    useEditorManager
      .getState()
      .getEditor(sessionId)
      ?.editor?.attachFiles(...attachments);
}

/** Shows the attach dialog for pasted or dropped files, then attaches them. */
export async function attachPickedFiles(
  sessionId: string,
  files: PickedFile[]
) {
  await AttachFilesDialog.show({ files, onDone: attachToEditor(sessionId) });
}

/** Whether the user may add attachments now (signed in); tells them if not. */
export function canAttach() {
  if (useUserStore.getState().isLoggedIn) return true;
  ConfirmDialog.show({
    title: strings.notLoggedIn(),
    subtitle: strings.loginToUploadAttachments(),
    positiveButtonText: strings.okay()
  });
  return false;
}

/** Shows the file picker and attaches what was chosen. */
export function pickAndAttach(sessionId: string, mime: string) {
  return insertAttachments(mime, attachToEditor(sessionId));
}

/** Previews an image in the viewer, or a PDF in the side panel. */
export async function previewAttachment(
  sessionId: string,
  data: { hash: string; type?: string }
) {
  try {
    const { hash, type } = data;
    const attachment = await db.attachments.attachment(hash);
    if (!attachment) throw new Error("No attachment found with hash: " + hash);
    if (attachment.mimeType.startsWith("image/") || type === "image") {
      await previewImageAttachment(attachment);
    } else if (
      type === "file" &&
      attachment.mimeType.startsWith("application/pdf")
    ) {
      await previewDocument(hash, sessionId);
    } else {
      logger.info("Attachment cannot be previewed", {
        hash,
        type,
        mimeType: attachment?.mimeType
      });
      showToast("error", strings.attachmentPreviewFailed());
    }
  } catch (e) {
    logger.error(e, "Failed to preview attachment", { data });
    showToast(
      "error",
      (e as Error).message || strings.attachmentPreviewFailed()
    );
  }
}

/** Lets the user pick a note (or heading) to link to. */
export async function pickInternalLink(attributes?: {
  href: string;
  title?: string;
}) {
  const link = await NoteLinkingDialog.show({ attributes });
  return link || undefined;
}

/**
 * The host actions both engines take the same way: saving, previewing and
 * picking attachments, and linking to a note.
 */
export function createAttachmentActions(
  sessionId: string
): Pick<
  EditorHostActions,
  | "downloadAttachment"
  | "previewAttachment"
  | "openAttachmentPicker"
  | "createInternalLink"
> {
  return {
    downloadAttachment: (attachment) => saveAttachment(attachment.hash),
    previewAttachment: (attachment) => previewAttachment(sessionId, attachment),
    openAttachmentPicker: async (type) => {
      if (!canAttach()) return;
      await pickAndAttach(sessionId, type === "file" ? "*/*" : "image/*");
    },
    createInternalLink: (attributes) => pickInternalLink(attributes)
  };
}
