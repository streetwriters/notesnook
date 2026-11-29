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

import { forwardRef, useImperativeHandle, useRef } from "react";
import ReactAvatarEditor from "react-avatar-editor";
import type * as AvatarContract from "../contracts/avatar-editor";

/** The contract's AvatarEditor on react-avatar-editor's canvas. */
export const AvatarEditor = forwardRef<
  AvatarContract.AvatarEditorHandle,
  AvatarContract.AvatarEditorProps
>(function AvatarEditor(props, ref) {
  const editor = useRef<ReactAvatarEditor>(null);
  useImperativeHandle(
    ref,
    () => ({
      getScaledImage: async ({ type, quality }) => {
        if (!editor.current) throw new Error("The editor is not ready.");
        return editor.current
          .getImageScaledToCanvas()
          .toDataURL(type, quality);
      }
    }),
    []
  );
  return (
    <ReactAvatarEditor
      ref={editor}
      data-test-id={props["data-test-id"]}
      image={props.image}
      width={props.width}
      height={props.height}
      border={props.border}
      borderRadius={props.borderRadius}
      color={props.color}
      scale={props.scale}
      style={props.style}
    />
  );
});
