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

import type { PickedFile } from "./files";

export interface ImageCompressor {
  compress(
    file: PickedFile,
    options: {
      maxWidth: number | ((naturalWidth: number) => number);
      quality: number;
    }
  ): Promise<Uint8Array>;
  /** The image's size in pixels, or undefined when it can't be read. */
  dimensions(
    file: PickedFile
  ): Promise<{ width: number; height: number } | undefined>;
}
