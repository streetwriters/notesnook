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

import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  type ReactNode
} from "react";
import { type Attachment, type LinkAttributes } from "@notesnook/editor";
import type {
  EditorHandle,
  EditorHostActions
} from "@notesnook/ui-kit/contracts/editor";
import Tiptap from "./tiptap";
import { useEditorManager } from "./manager";
import { toPickedFile } from "../../platform/files";
import type { ShellSurfaceProps } from "./types";
import { useEditorStore } from "../../stores/editor-store";
import { useStore as useUserStore } from "../../stores/user-store";
import { db } from "../../common/db";
import {
  saveAttachment,
  downloadAttachment,
  previewImageAttachment
} from "../../common/attachments";
import { insertAttachments } from "./picker";
import { NoteLinkingDialog } from "../../dialogs/note-linking-dialog";
import { ConfirmDialog } from "../../dialogs/confirm";
import { showToast } from "../../utils/toast";
import { logger } from "../../utils/logger";
import Config from "../../utils/config";
import { strings } from "@notesnook/intl";

/** What the shell hands the surface: the contract's props plus the title box
 * and header as children, which go inside the editor's scroll area. */
export type TiptapSurfaceProps = ShellSurfaceProps & { children?: ReactNode };

/** What Tiptap's editor asks the app for: attachments, previews and links. */
function useTiptapHost(sessionId: string): EditorHostActions {
  return useMemo(
    () => ({
      downloadAttachment: (attachment) => saveAttachment(attachment.hash),
      previewAttachment: async (data) => {
        try {
          const { hash, type } = data;
          const attachment = await db.attachments.attachment(hash);
          if (!attachment)
            throw new Error("No attachment found with hash: " + hash);
          if (attachment.mimeType.startsWith("image/") || type === "image") {
            await previewImageAttachment(attachment);
          } else if (
            type === "file" &&
            attachment.mimeType.startsWith("application/pdf")
          ) {
            useEditorStore.setState({ documentPreview: { hash } });
            const blob = await downloadAttachment(hash, "blob", sessionId);
            if (!blob) {
              useEditorStore.setState({ documentPreview: undefined });
              return;
            }
            useEditorStore.setState({
              documentPreview: { url: URL.createObjectURL(blob), hash }
            });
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
      },
      openAttachmentPicker: async (type) => {
        if (!useUserStore.getState().isLoggedIn) {
          ConfirmDialog.show({
            title: strings.notLoggedIn(),
            subtitle: strings.loginToUploadAttachments(),
            positiveButtonText: strings.okay()
          });
          return;
        }

        const mime = type === "file" ? "*/*" : "image/*";
        await insertAttachments(mime, (attachments) => {
          const editor = useEditorManager
            .getState()
            .getEditor(sessionId)?.editor;
          if (!editor) return;
          editor?.attachFiles(...attachments);
        });
      },
      getAttachmentData: async (attachment) => {
        logger.debug("Getting attachment data", {
          hash: attachment.hash,
          type: attachment.type
        });

        const result = await downloadAttachment(
          attachment.hash,
          attachment.type === "web-clip" ? "text" : "base64",
          sessionId
        );

        if (!result)
          logger.debug("Got no result after downloading attachment", {
            hash: attachment.hash,
            type: attachment.type
          });

        return result;
      },
      createInternalLink: async (attributes) => {
        const link = await NoteLinkingDialog.show({ attributes });
        // Tiptap's link may carry `title: null`; the contract's does not.
        return (link || undefined) as
          | { href: string; title?: string }
          | undefined;
      }
    }),
    [sessionId]
  );
}

/**
 * The editor handle for a session. It forwards to the editor Tiptap publishes
 * in the editor manager, so it can be handed out before the editor exists
 * (while the note hydrates) and does nothing until it does.
 */
export function createTiptapHandle(sessionId: string): EditorHandle {
  const editor = () => useEditorManager.getState().getEditor(sessionId)?.editor;
  return {
    focus: (options) => editor()?.focus(options),
    undo: () => editor()?.undo(),
    redo: () => editor()?.redo(),
    updateContent: (html) => editor()?.updateContent(html),
    getContent: () => editor()?.getContent() ?? "",
    getSelection: () => editor()?.getSelection() ?? { from: 0, to: 0 },
    attachFiles: (...files) =>
      editor()?.attachFiles(...(files as Attachment[])),
    sendAttachmentProgress: (hash, progress) =>
      editor()?.sendAttachmentProgress(hash, progress),
    startSearch: () => editor()?.startSearch(),
    scrollToHeading: (id) => editor()?.scrollToHeading(id)
  };
}

/**
 * Web's `EditorSurface`: Tiptap behind the kit contract. It maps the
 * contract's props and host actions to Tiptap's, and publishes the editor's
 * state (statistics, headings, undo and redo) through the contract's
 * callbacks. Tiptap itself, and what it writes to the editor manager, are
 * unchanged.
 */
export const EditorSurface = forwardRef<EditorHandle, TiptapSurfaceProps>(
  function EditorSurface(props, ref) {
    const {
      sessionId,
      children,
      isHydrating,
      spellcheck,
      readonly,
      nonce,
      content,
      onReady,
      onSave,
      onContentChange,
      onSelectionChange,
      onAttachFiles,
      onAutoSaveDisabled
    } = props;

    const host = useTiptapHost(sessionId);
    const handle = useMemo(() => createTiptapHandle(sessionId), [sessionId]);
    useImperativeHandle(ref, () => handle, [handle]);

    return (
      <Tiptap
        id={sessionId}
        isHydrating={isHydrating}
        nonce={nonce}
        readonly={readonly}
        spellcheck={spellcheck}
        content={content}
        downloadOptions={{
          corsHost: Config.get("corsProxy", "https://cors.notesnook.com")
        }}
        onLoad={() => onReady?.(handle)}
        onSelectionChange={({ from, to }) => onSelectionChange?.({ from, to })}
        onContentChange={() => onContentChange?.()}
        onChange={(getHtml) => onSave?.(getHtml())}
        onDownloadAttachment={(attachment) =>
          host.downloadAttachment?.(attachment)
        }
        onPreviewAttachment={(attachment) =>
          host.previewAttachment?.(attachment)
        }
        onInsertAttachment={(type) => host.openAttachmentPicker?.(type)}
        onGetAttachmentData={async (attachment) =>
          host.getAttachmentData?.(attachment)
        }
        // Tiptap only takes over pasted files when this is set.
        onAttachFiles={
          onAttachFiles
            ? (files) => onAttachFiles(files.map(toPickedFile))
            : undefined
        }
        onInsertInternalLink={async (attributes) =>
          (await host.createInternalLink?.(
            attributes as { href: string; title?: string } | undefined
          )) as LinkAttributes | undefined
        }
        onAutoSaveDisabled={() => onAutoSaveDisabled?.()}
      >
        {children}
      </Tiptap>
    );
  }
);
