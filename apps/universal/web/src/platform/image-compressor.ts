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

import type { ImageCompressor } from "../../../app/src/platform";
import { pickedFileToFile } from "./files";

export const imageCompressor: ImageCompressor = {
  async compress(picked, options) {
    const { compressImage } = await import("./compress-image");
    const file = await pickedFileToFile(picked);
    const { maxWidth } = options;
    const blob = await compressImage(file, {
      quality: options.quality,
      // Scale to fit maxWidth, keeping the aspect ratio.
      width: (naturalWidth) => naturalWidth,
      height: (_, naturalHeight) => naturalHeight,
      resize: "contain",
      maxWidth:
        typeof maxWidth === "function"
          ? (naturalWidth: number) => maxWidth(naturalWidth)
          : maxWidth
    });
    return new Uint8Array(await blob.arrayBuffer());
  },
  dimensions(file) {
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
};
