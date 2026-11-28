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

export interface ClipboardFormats {
  "text/html"?: string;
  "text/markdown"?: string;
  "text/plain": string;
}

export interface Clipboard {
  write(formats: ClipboardFormats): Promise<void>;
  /** Copies an image. Rejects where images can't be copied. */
  writeImage(image: Blob): Promise<void>;
}
