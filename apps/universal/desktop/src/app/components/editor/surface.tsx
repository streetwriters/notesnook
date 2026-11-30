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

import { forwardRef, useEffect, useRef } from "react";
import { strings } from "@notesnook/intl";
import {
  EditorSurface as NativeSurface,
  Flex,
  type EditorHandle
} from "@notesnook/ui-kit";
import { useEditorStore } from "../../stores/editor-store";
import { useEditorManager } from "./manager";
import { useEditorHostActions } from "./use-host-actions";
import { useDeniedPermissions } from "./use-denied-permissions";
import type { ShellSurfaceProps } from "./types";

/**
 * Desktop's `EditorSurface`: the native editor behind the shell's props. It
 * adds what the engine needs and the shell does not know: the host actions
 * and denied permissions, the editor's state (statistics, headings, undo and
 * redo) written to the editor manager as Tiptap does on web, and the editor
 * registered with the manager once it is ready.
 */
export const EditorSurface = forwardRef<EditorHandle, ShellSurfaceProps>(
  function EditorSurface(props, ref) {
    const {
      sessionId,
      children,
      readonly,
      nonce,
      content,
      onContentChange,
      onSave,
      onSelectionChange,
      onReady,
      onAutoSaveDisabled,
      onAttachFiles
    } = props;
    const host = useEditorHostActions(sessionId);
    const handle = useRef<EditorHandle | null>(null);

    // A session can turn into another note's (a blank tab opening a note)
    // after the editor has loaded: the surface only reloads on a new session
    // or nonce, so load what the shell now holds when it differs.
    const stored = content?.();
    useEffect(() => {
      if (stored === undefined) return;
      const editor = handle.current;
      if (editor && editor.getContent() !== stored) editor.updateContent(stored);
    }, [stored]);
    const deniedPermissions = useDeniedPermissions();

    return (
      <>
        <Flex
          data-test-id="editor-toolbar"
          sx={{ height: 34, flexShrink: 0 }}
        />
        {children}
        <NativeSurface
          ref={ref}
          sessionId={sessionId}
          readonly={readonly}
          nonce={nonce}
          placeholder={strings.startWritingNote()}
          content={content}
          onContentChange={onContentChange}
          onSelectionChange={onSelectionChange}
          onSave={onSave}
          onStatisticsChange={(statistics) =>
            useEditorManager.getState().updateEditor(sessionId, { statistics })
          }
          onHeadingsChange={(tableOfContents) =>
            useEditorManager
              .getState()
              .updateEditor(sessionId, { tableOfContents })
          }
          onUndoRedoChange={({ canUndo, canRedo }) =>
            useEditorManager
              .getState()
              .updateEditor(sessionId, { canUndo, canRedo })
          }
          onReady={(ready) => {
            handle.current = ready;
            useEditorManager
              .getState()
              .setEditor(sessionId, { editor: ready });
            onReady?.(ready);
          }}
          onAutoSaveDisabled={onAutoSaveDisabled}
          host={host}
          deniedPermissions={deniedPermissions}
          onPreviewDocument={(hash) =>
            useEditorStore.setState({ documentPreview: { hash } })
          }
          onAttachFiles={onAttachFiles}
        />
      </>
    );
  }
);
