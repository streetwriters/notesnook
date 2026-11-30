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

import type { PickedFile } from "@platform";
import { hashStream } from "../../interfaces/fs";

/** Hashes a file without reading it into memory (browser files stream). */
export async function hashFile(file: PickedFile) {
  const stream = file.stream?.();
  if (!stream) {
    const { createXXHash64 } = await import("hash-wasm");
    const hasher = await createXXHash64();
    hasher.init();
    hasher.update(await file.bytes());
    return { type: "xxh64" as const, hash: hasher.digest("hex") };
  }
  const { hash } = await hashStream(stream.getReader());
  return { type: "xxh64" as const, hash };
}

export function getImageDimensions(
  file: PickedFile
): Promise<{ width: number; height: number } | undefined> {
  return new Promise((resolve) => {
    const image = new Image();
    const uri = file.uri;
    image.onload = () => {
      URL.revokeObjectURL(uri);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(uri);
      resolve(undefined);
    };
    image.src = uri;
  });
}
