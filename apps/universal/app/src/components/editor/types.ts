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

import type { ReactNode } from "react";
import type { EditorAttachment as Attachment } from "@notesnook/ui-kit";
import type { EditorSurfaceProps } from "@notesnook/ui-kit/contracts/editor";

export const MAX_AUTO_SAVEABLE_WORDS = IS_TESTING ? 100 : 100_000;

export type NoteStatistics = {
  words: {
    total: number;
    selected?: number;
  };
  characters: {
    total: number;
    selected?: number;
  };
  paragraphs: {
    total: number;
    selected?: number;
  };
  spaces: {
    total: number;
    selected?: number;
  };
};

export interface IEditor {
  focus: (options?: {
    position?: "start" | "end" | { from: number; to: number };
    scrollIntoView?: boolean;
  }) => void;
  undo: () => void;
  redo: () => void;
  updateContent: (content: string) => void;
  attachFiles: (...files: Attachment[]) => void;
  sendAttachmentProgress: (hash: string, progress: number) => void;
  startSearch: () => void;
  getContent: () => string;
  getSelection: () => { from: number; to: number };
  scrollToHeading: (id: string) => void;
  /** Scrolls a block (by the id Tiptap gives it) into view; engines without block ids leave it out. */
  scrollToBlock?: (id: string) => void;
  /** Scrolls the search result with this id to the middle; engines that mark results in the DOM only. */
  scrollToSearchResult?: (id: string) => void;
}

/**
 * What the shell (`index.tsx`) gives a target's `EditorSurface`: the contract's
 * session, content and save props, plus the title box and header as children,
 * which a surface renders above the document. A surface builds what is
 * engine-specific itself: the host actions, the denied permissions, and what
 * it publishes to the editor manager.
 */
export type ShellSurfaceProps = Pick<
  EditorSurfaceProps,
  | "sessionId"
  | "readonly"
  | "nonce"
  | "content"
  | "onContentChange"
  | "onSave"
  | "onSelectionChange"
  | "onReady"
  | "onAutoSaveDisabled"
  | "onAttachFiles"
> & {
  isHydrating?: boolean;
  spellcheck?: boolean;
  children?: ReactNode;
};
