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

import type { ImageCompressor } from "../../../../../app/src/platform";

export const imageCompressor: ImageCompressor = {
  async compress(file, { maxWidth, quality }) {
    const bitmap = await createImageBitmap(
      new Blob([(await file.bytes()) as BlobPart], { type: file.type })
    );
    const limit =
      typeof maxWidth === "function" ? maxWidth(bitmap.width) : maxWidth;
    const scale = Math.min(1, limit / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")
      ?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (!blob) throw new Error("Could not compress the image");
    return new Uint8Array(await blob.arrayBuffer());
  }
};
