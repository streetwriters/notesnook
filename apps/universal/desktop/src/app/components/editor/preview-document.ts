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

import { useEditorStore } from "../../stores/editor-store";
import { downloadAttachment } from "../../common/attachments";

/**
 * Shows a PDF in the side panel: the native viewer takes a `data:` URL (the
 * attachments list hands it the same) and no blob URL exists there.
 */
export async function previewDocument(hash: string, sessionId: string) {
  useEditorStore.setState({ documentPreview: { hash } });
  const base64 = await downloadAttachment(hash, "base64", sessionId);
  if (!base64) {
    useEditorStore.setState({ documentPreview: undefined });
    return;
  }
  useEditorStore.setState({
    documentPreview: { url: `data:application/pdf;base64,${base64}`, hash }
  });
}
