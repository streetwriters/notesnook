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

import { crypto, type PickedFile } from "@platform";

export async function hashFile(file: PickedFile) {
  return {
    type: "xxh64" as const,
    hash: await crypto.xxh64(await file.bytes())
  };
}

/** The native editor reads image sizes itself. */
export function getImageDimensions(
  _file: PickedFile
): Promise<{ width: number; height: number } | undefined> {
  return Promise.resolve(undefined);
}
