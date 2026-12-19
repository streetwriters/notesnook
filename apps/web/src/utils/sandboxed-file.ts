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

import { desktop } from "../common/desktop-bridge";

// Under Flatpak, a file dropped or pasted from a host path the sandbox can't
// see arrives with size 0 and throws when read.
export async function isSandboxedFile(file: File): Promise<boolean> {
  if (file.size > 0 || !(await isFlatpak())) return false;

  return await file.arrayBuffer().then(
    () => false,
    () => true
  );
}

let flatpak: boolean | undefined;
async function isFlatpak() {
  if (!desktop) return false;
  flatpak ??= await desktop.integration.isFlatpak
    .query()
    .catch(() => undefined);
  return flatpak ?? true;
}
