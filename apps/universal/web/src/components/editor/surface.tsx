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
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type ReactNode
} from "react";
import {
  scrollIntoViewById,
  type Attachment,
  type DownloadOptions,
  type LinkAttributes
} from "@notesnook/editor";
import type {
  EditorHandle,
  EditorSurfaceProps
} from "@notesnook/ui-kit/contracts/editor";
import Tiptap from "./tiptap";
import { useEditorManager } from "./manager";
import { toPickedFile } from "../../platform/files";

/** What web adds to the contract: the title box and header go inside the
 * editor's scroll area, and a few inputs only Tiptap's DOM host needs. */
export type TiptapSurfaceProps = EditorSurfaceProps & {
  children?: ReactNode;
  isHydrating?: boolean;
  spellcheck?: boolean;
  downloadOptions?: DownloadOptions;
};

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
    scrollToHeading: (id) => scrollIntoViewById(id, "scroll-margin-top: 35px;")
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
      downloadOptions,
      readonly,
      nonce,
      content,
      host,
      onReady,
      onSave,
      onContentChange,
      onSelectionChange,
      onAttachFiles,
      onAutoSaveDisabled
    } = props;

    const handle = useMemo(() => createTiptapHandle(sessionId), [sessionId]);
    useImperativeHandle(ref, () => handle, [handle]);

    // The latest callbacks, for the subscriptions below that outlive a render.
    const latest = useRef(props);
    latest.current = props;

    useEffect(() => {
      const { subscribe } = useEditorManager;
      const unsubscribers = [
        subscribe(
          (s) => s.editors[sessionId]?.statistics,
          (statistics) => {
            if (statistics) latest.current.onStatisticsChange?.(statistics);
          }
        ),
        subscribe(
          (s) => s.editors[sessionId]?.tableOfContents,
          (toc) => {
            if (!toc) return;
            latest.current.onHeadingsChange?.(
              toc.map(({ level, title, id }) => ({ level, title, id }))
            );
          }
        ),
        subscribe(
          (s) => {
            const editor = s.editors[sessionId];
            return editor ? `${!!editor.canUndo}:${!!editor.canRedo}` : "";
          },
          (state) => {
            if (!state) return;
            const [canUndo, canRedo] = state.split(":");
            latest.current.onUndoRedoChange?.({
              canUndo: canUndo === "true",
              canRedo: canRedo === "true"
            });
          }
        )
      ];
      return () => {
        for (const unsubscribe of unsubscribers) unsubscribe();
      };
    }, [sessionId]);

    return (
      <Tiptap
        id={sessionId}
        isHydrating={isHydrating}
        nonce={nonce}
        readonly={readonly}
        spellcheck={spellcheck}
        content={content}
        downloadOptions={downloadOptions}
        onLoad={() => onReady?.(handle)}
        onSelectionChange={({ from, to }) => onSelectionChange?.({ from, to })}
        onContentChange={() => onContentChange?.()}
        onChange={(getHtml) => onSave?.(getHtml())}
        onDownloadAttachment={(attachment) =>
          host?.downloadAttachment?.(attachment)
        }
        onPreviewAttachment={(attachment) =>
          host?.previewAttachment?.(attachment)
        }
        onInsertAttachment={(type) => host?.openAttachmentPicker?.(type)}
        onGetAttachmentData={
          host?.getAttachmentData
            ? async (attachment) => host.getAttachmentData?.(attachment)
            : undefined
        }
        // Tiptap only takes over pasted files when this is set.
        onAttachFiles={
          onAttachFiles
            ? (files) => onAttachFiles(files.map(toPickedFile))
            : undefined
        }
        onInsertInternalLink={async (attributes) =>
          (await host?.createInternalLink?.(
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
