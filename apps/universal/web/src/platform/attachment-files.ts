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

import type { AttachmentFiles } from "../../../app/src/platform";
import {
  checkUpload,
  decryptFile,
  FileStorage,
  getUploadedFileSize,
  saveFile,
  streamablefs,
  streamingDecryptFile,
  writeEncryptedFile
} from "../interfaces/fs";
import { pickedFileToFile } from "./files";

/**
 * Attachments live encrypted in IndexedDB (`interfaces/fs.ts`). The web has
 * no temporary files: a decrypted file is handed out as an object URL, which
 * `removeTempFile` revokes.
 */
export const attachmentFiles: AttachmentFiles = {
  storage: FileStorage,
  streamablefs,
  writeEncryptedFile: async (file, key, hash) =>
    writeEncryptedFile(await pickedFileToFile(file), key, hash),
  checkUpload,
  getUploadedFileSize,
  async decryptFile(filename, metadata) {
    const blob = await decryptFile(filename, metadata);
    return blob ? new Uint8Array(await blob.arrayBuffer()) : false;
  },
  streamingDecryptFile: async (filename, metadata) =>
    (await streamingDecryptFile(filename, metadata)) ?? false,
  saveFile,
  async decryptToTempFile(filename, metadata) {
    const blob = await decryptFile(filename, metadata);
    if (!blob) return false;
    return URL.createObjectURL(blob);
  },
  async removeTempFile(path) {
    URL.revokeObjectURL(path);
  }
};
