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

import { Editor, Extension, posToDOMRect } from "@tiptap/core";
import { inlineDebounce } from "../../utils/debounce.js";

type KeepInViewOptions = {
  scrollIntoViewOnWindowResize: boolean;
};

export const KeepInView = Extension.create<
  KeepInViewOptions,
  {
    onWindowResize?: (() => void) | undefined;
  }
>({
  name: "keepinview",
  addOptions() {
    return {
      scrollIntoViewOnWindowResize: true
    };
  },

  addStorage() {
    return {
      onWindowResize: undefined
    };
  },

  onCreate() {
    if (this.storage.onWindowResize) return;
    this.storage.onWindowResize = () => {
      if (!this.editor.isFocused) return;
      inlineDebounce(
        "keep_in_view_resize",
        () => keepLastLineInView(this.editor),
        100
      );
    };
    if (this.options.scrollIntoViewOnWindowResize)
      window.addEventListener("resize", this.storage.onWindowResize);
    window.visualViewport?.addEventListener(
      "resize",
      this.storage.onWindowResize
    );
  },

  onDestroy() {
    if (!this.storage.onWindowResize) return;
    window.removeEventListener("resize", this.storage.onWindowResize);
    window.visualViewport?.removeEventListener(
      "resize",
      this.storage.onWindowResize
    );
    this.storage.onWindowResize = undefined;
  },
  onSelectionUpdate() {
    inlineDebounce(
      "keep_in_view",
      () => {
        keepLastLineInView(this.editor);
      },
      100
    );
  }
});

export function keepLastLineInView(
  editor: Editor,
  THRESHOLD = 24,
  SCROLL_THRESHOLD = 100
) {
  if (
    !editor.view ||
    editor.view.isDestroyed ||
    !editor.isFocused ||
    !editor.state.selection.empty ||
    !editor.isEditable
  )
    return;

  // Scroll the editor's own container only. Scrolling the document can pan
  // the mobile viewport and hide the journal header behind browser controls.
  const container = findScrollContainer(editor.view.dom);
  if (!container) return;
  const viewport = window.visualViewport;
  if (viewport && Math.abs(viewport.scale - 1) > 0.01) return;

  const pos = editor.state.selection.from;
  const rect = posToDOMRect(
    editor.view,
    pos,
    Math.min(pos + 1, editor.state.doc.content.size)
  );
  const bounds = container.getBoundingClientRect();
  const viewportTop = viewport?.offsetTop ?? 0;
  const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
  const top = Math.max(bounds.top, viewportTop);
  const bottom = Math.min(bounds.bottom, viewportBottom);
  if (bottom <= top) return;

  const margin = Math.min(THRESHOLD, (bottom - top) / 4);
  const popup = document.querySelector(".editor-mobile-toolbar-popup");
  const bottomMargin = popup ? Math.min(SCROLL_THRESHOLD, margin + 60) : margin;
  let delta = 0;
  if (rect.top < top + margin) delta = rect.top - top - margin;
  else if (rect.bottom > bottom - bottomMargin)
    delta = rect.bottom - bottom + bottomMargin;

  if (delta) {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const touch = window.matchMedia("(pointer: coarse)").matches;
    container.scrollBy({
      top: delta,
      behavior: touch || reducedMotion ? "auto" : "smooth"
    });
  }
}

function findScrollContainer(element: HTMLElement) {
  let parent = element.parentElement;
  while (
    parent &&
    parent !== document.body &&
    parent !== document.documentElement
  ) {
    const overflow = window.getComputedStyle(parent).overflowY;
    if (
      (overflow === "auto" ||
        overflow === "scroll" ||
        overflow === "overlay") &&
      parent.scrollHeight > parent.clientHeight + 1
    )
      return parent;
    parent = parent.parentElement;
  }
  return undefined;
}
