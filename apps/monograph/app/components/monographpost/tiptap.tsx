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
import { EditorPortals, useTiptap } from "@notesnook/editor";
import { writeToClipboard } from "./clipboard";

export type TipTapProps = {
  editorContainer: () => HTMLElement;
  onLoad?: () => void;
  content: string;
};

export default function TipTap(props: TipTapProps) {
  const { onLoad, content, editorContainer } = props;
  const editor = useTiptap(
    {
      isMobile: false,
      element: editorContainer(),
      editable: false,
      content,
      onCreate: () => {
        if (onLoad) onLoad();
      },
      copyToClipboard(text, html) {
        writeToClipboard({"text/plain": text, "text/html": html});
      },
    },
    []
  );
  return <EditorPortals editor={editor} />;
}
