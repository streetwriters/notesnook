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

import { useLayoutEffect, useMemo, useRef } from "react";
import { getFontById } from "@notesnook/editor";
import type { SxStyle } from "@notesnook/ui-kit";
import { useEditorManager } from "./manager";

export { replaceDateTime } from "@notesnook/editor";

export function resizeTextarea(input: HTMLTextAreaElement) {
  if (input.scrollHeight === 0) return;

  input.style.height = "auto";
  requestAnimationFrame(() => {
    input.style.height = input.scrollHeight + "px";
  });
}

/** The title textarea on the web: a DOM textarea that grows with its text
 * (`field-sizing`, with `resizeTextarea` for browsers without it), with
 * spellcheck and text direction, and Enter moving on to the editor. */
export function useTitleBoxHost(
  id: string,
  title: string,
  fontFamily: string,
  spellcheck: boolean
) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const font = useMemo(
    () => getFontById(fontFamily)?.font || "heading",
    [fontFamily]
  );

  useLayoutEffect(() => {
    if (ref.current) resizeTextarea(ref.current);
  }, [title]);

  return {
    props: {
      ref,
      id: `editor-title-${id}`,
      "data-session-id": id,
      className: "editorTitle",
      spellCheck: spellcheck,
      dir: "auto",
      wrap: "soft",
      onKeyDown: (e: { key: string; preventDefault: () => void }) => {
        if (e.key === "Enter") e.preventDefault();
      },
      onKeyUp: (e: { key: string; preventDefault: () => void }) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        useEditorManager.getState().getEditor(id)?.editor?.focus({
          scrollIntoView: true
        });
      }
    },
    sx: {
      m: 0,
      py: 1,
      px: 0,
      fontFamily: font,
      fontSize: ["1.625em", "1.625em", "1.8em"] as string[],
      fontWeight: "heading",
      width: "100%",
      fieldSizing: "content",
      whiteSpace: "pre-wrap",
      resize: "none",
      overflow: "hidden",
      "::placeholder": {
        color: "placeholder"
      }
    } satisfies SxStyle
  } as const;
}
