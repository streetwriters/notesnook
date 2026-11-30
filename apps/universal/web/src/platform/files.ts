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

import type {
  Files,
  PickedFile,
  WritableFile
} from "../../../app/src/platform";

// The browser File behind each PickedFile this service handed out.
const pickedFiles = new WeakMap<PickedFile, File>();

export function toPickedFile(file: File): PickedFile {
  const picked: PickedFile = {
    name: file.name,
    size: file.size,
    type: file.type || "application/octet-stream",
    get uri() {
      return URL.createObjectURL(file);
    },
    text: () => file.text(),
    bytes: async () => new Uint8Array(await file.arrayBuffer()),
    stream: () => file.stream()
  };
  pickedFiles.set(picked, file);
  return picked;
}

/** The browser File of a PickedFile (made from its bytes when it has none). */
export async function pickedFileToFile(picked: PickedFile): Promise<File> {
  return (
    pickedFiles.get(picked) ??
    new File([(await picked.bytes()) as BlobPart], picked.name, {
      type: picked.type
    })
  );
}

function toWritableFile(stream: WritableStream<Uint8Array>): WritableFile {
  const writer = stream.getWriter();
  return {
    write: (chunk) => writer.write(chunk),
    close: () => writer.close(),
    abort: () => writer.abort()
  };
}

/**
 * Files on the web: picked through a file input, written as a download
 * (stream-saver, through the service worker). There are no paths, so
 * `createAt` and `readBytes` are not available.
 */
export const files: Files = {
  fromDropped: (file) => toPickedFile(file as unknown as File),
  pick({ acceptedFileTypes, multiple }) {
    // The input must be clicked synchronously, inside the user's gesture.
    const input = document.createElement("input");
    input.setAttribute("type", "file");
    input.setAttribute("multiple", `${multiple || false}`);
    input.setAttribute("accept", acceptedFileTypes);
    input.dispatchEvent(new MouseEvent("click"));
    return new Promise((resolve) => {
      input.oncancel = () => resolve([]);
      input.onchange = () =>
        resolve(Array.from(input.files || []).map(toPickedFile));
    });
  },
  async create(filename) {
    const { createWriteStream } = await import("./stream-saver");
    return toWritableFile(await createWriteStream(filename));
  },
  async createAt() {
    throw new Error("files.createAt is not available on the web");
  },
  async readBytes() {
    throw new Error("files.readBytes is not available on the web");
  }
};
