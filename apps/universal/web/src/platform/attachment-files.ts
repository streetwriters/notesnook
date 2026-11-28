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

import type { IFileStorage } from "@notesnook/core";
import type { StreamableFS } from "@notesnook/streamable-fs";
import type { AttachmentFiles } from "../../../app/src/platform";
import { pickedFileToFile } from "./files";
import { lazyObject, once } from "./lazy";

// interfaces/fs pulls in the database, the crypto worker and axios, so it
// loads on the first attachment operation.
const fs = once(() => import("../interfaces/fs"));

function cancellable(
  operation: "downloadFile" | "uploadFile"
): IFileStorage["downloadFile"] {
  return (filename, requestOptions) => {
    const inner = fs().then(({ FileStorage }) =>
      FileStorage[operation](filename, requestOptions)
    );
    return {
      execute: () => inner.then((c) => c.execute()),
      cancel: (reason) => inner.then((c) => c.cancel(reason))
    };
  };
}

/**
 * Attachments live encrypted in OPFS, the Cache API or IndexedDB
 * (`interfaces/fs.ts`). The web has no temporary files: a decrypted file is
 * handed out as an object URL, which `removeTempFile` revokes.
 */
export const attachmentFiles: AttachmentFiles = {
  storage: lazyObject<IFileStorage>(async () => (await fs()).FileStorage, {
    downloadFile: cancellable("downloadFile"),
    uploadFile: cancellable("uploadFile")
  }),
  streamablefs: lazyObject<StreamableFS>(async () => (await fs()).streamablefs),
  async writeEncryptedFile(file, key, hash) {
    const { writeEncryptedFile } = await fs();
    return writeEncryptedFile(await pickedFileToFile(file), key, hash);
  },
  checkUpload: async (...args) => (await fs()).checkUpload(...args),
  getUploadedFileSize: async (...args) =>
    (await fs()).getUploadedFileSize(...args),
  async decryptFile(filename, metadata) {
    const blob = await (await fs()).decryptFile(filename, metadata);
    return blob ? new Uint8Array(await blob.arrayBuffer()) : false;
  },
  streamingDecryptFile: async (filename, metadata) =>
    (await (await fs()).streamingDecryptFile(filename, metadata)) ?? false,
  saveFile: async (...args) => (await fs()).saveFile(...args),
  async decryptToTempFile(filename, metadata) {
    const blob = await (await fs()).decryptFile(filename, metadata);
    if (!blob) return false;
    return URL.createObjectURL(blob);
  },
  async removeTempFile(path) {
    URL.revokeObjectURL(path);
  }
};
