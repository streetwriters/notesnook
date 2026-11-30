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

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { IEditor, NoteStatistics } from "./types";
import type { EditorScroll } from "./active-headings";
import createStore from "../../common/store";
import BaseStore from "../../stores";
import type { EditorHeading as TOCItem } from "@notesnook/ui-kit";
import type { ToolbarDefinition } from "../../common/toolbar-types";
import Config from "../../utils/config";
import { getCurrentPreset } from "../../common/toolbar-config";
import { getActiveHeadingIds } from "./active-headings";
import { EDITOR_LINE_HEIGHT, EDITOR_ZOOM } from "./common";

type EditorConfig = {
  fontFamily: string;
  fontSize: number;
  zoom: number;
  lineHeight: number;
};

type EditorContext = {
  editor?: IEditor;
  canUndo?: boolean;
  canRedo?: boolean;
  statistics?: NoteStatistics;
  tableOfContents?: TOCItem[];
};

class EditorManager extends BaseStore<EditorManager> {
  activeEditorId?: string;
  toolbarConfig?: ToolbarDefinition;
  editorConfig: EditorConfig = Config.get("editorConfig", {
    fontFamily: "sans-serif",
    fontSize: 14,
    zoom: EDITOR_ZOOM.DEFAULT,
    lineHeight: EDITOR_LINE_HEIGHT.DEFAULT
  });
  editors: Record<string, EditorContext | undefined> = {};

  getEditor = (id: string): EditorContext | undefined => {
    return this.get().editors[id];
  };

  setEditor = (id: string, editor?: EditorContext) => {
    this.set((state) => {
      if (!editor) delete state.editors[id];
      else state.editors[id] = editor;
      state.activeEditorId = editor
        ? id
        : id === state.activeEditorId
        ? undefined
        : state.activeEditorId;
    });
  };

  updateEditor = (
    id: string,
    partial:
      | Partial<EditorContext>
      | ((oldState: EditorContext) => Partial<EditorContext>)
  ) => {
    this.set((state) => {
      const oldState = state.editors[id];
      if (!oldState) return;
      state.activeEditorId = id;
      const newPartialState =
        typeof partial === "function" ? partial(oldState) : partial;
      state.editors[id] = { ...oldState, ...newPartialState };
    });
  };

  setEditorConfig = (config: Partial<EditorConfig>) => {
    const oldConfig = this.get().editorConfig;
    this.set({
      editorConfig: Config.set("editorConfig", {
        ...oldConfig,
        ...config
      })
    });
  };
}

const [useEditorManager] = createStore<EditorManager>(
  (set, get) => new EditorManager(set, get)
);

export { useEditorManager };

export function useEditor(id: string) {
  return useEditorManager((store) => store.editors[id]);
}

export function useToolbarConfig() {
  const toolbarConfig = useEditorManager((store) => store.toolbarConfig);
  const setToolbarConfig = useCallback(
    (config: ToolbarDefinition) =>
      useEditorManager.setState({ toolbarConfig: config }),
    []
  );
  useEffect(() => {
    getCurrentPreset().then((preset) =>
      useEditorManager.setState({ toolbarConfig: preset.tools })
    );
  }, []);

  return { toolbarConfig, setToolbarConfig };
}

export function useNoteStatistics(): NoteStatistics {
  return useEditorManager(
    (store) =>
      (store.activeEditorId &&
        store.editors[store.activeEditorId]?.statistics) || {
        words: { total: 0 },
        characters: { total: 0 },
        paragraphs: { total: 0 },
        spaces: { total: 0 }
      }
  );
}

const scrolls = new Map<string, EditorScroll>();
const scrollListeners = new Set<() => void>();

/**
 * The editor's scroll position, as the shell or surface that owns the scroll
 * container reports it. An engine that doesn't report it (the native editor)
 * leaves it unset, and no heading counts as in view.
 */
export function setEditorScroll(sessionId: string, scroll?: EditorScroll) {
  const old = scrolls.get(sessionId);
  if (old?.top === scroll?.top && old?.height === scroll?.height) return;
  if (scroll) scrolls.set(sessionId, scroll);
  else scrolls.delete(sessionId);
  scrollListeners.forEach((listener) => listener());
}

export function useActiveHeadingIds(sessionId: string, headings: TOCItem[]) {
  const key = useSyncExternalStore(
    (listener) => {
      scrollListeners.add(listener);
      return () => scrollListeners.delete(listener);
    },
    () => {
      const scroll = scrolls.get(sessionId);
      return scroll ? getActiveHeadingIds(headings, scroll).join(",") : "";
    }
  );
  return useMemo(() => new Set(key ? key.split(",") : []), [key]);
}

export function useEditorConfig() {
  const editorConfig = useEditorManager((store) => store.editorConfig);
  const setEditorConfig = useEditorManager((store) => store.setEditorConfig);
  return { editorConfig, setEditorConfig };
}

export const editorConfig = () => useEditorManager.getState().editorConfig;

export const onEditorConfigChange = (
  selector: (editorConfig: EditorConfig) => any,
  listener: (
    selectedState: EditorConfig,
    previousSelectedState: EditorConfig
  ) => void
) => useEditorManager.subscribe((s) => selector(s.editorConfig), listener);
