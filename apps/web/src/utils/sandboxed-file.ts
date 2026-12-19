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

/**
 * Inside the Flatpak sandbox, a file dragged or pasted in from the host's
 * file manager arrives as a host path the sandbox can't see (the Flathub
 * build only has access to ~/Documents/Notesnook). Chromium still hands us a
 * `File` for it, but with `size` 0, and reading it throws `NotFoundError`.
 * Files picked through the file chooser come through the document portal and
 * are readable.
 *
 * Returns the error to show for such a file, or `undefined` when the file is
 * fine. Outside Flatpak the file is never read.
 */
export async function getSandboxReadError(
  file: File
): Promise<string | undefined> {
  if (file.size > 0 || !(await isFlatpak())) return;

  const readable = await file.arrayBuffer().then(
    () => true,
    () => false
  );
  if (readable) return;

  return `Notesnook can't read "${file.name}". The Flatpak version can't open files dragged or pasted from outside the app. Add it from the editor's + menu > Attachment instead.`;
}

// Asked of the desktop app rather than read from the settings store, which
// reports `false` until it has loaded.
let flatpak: boolean | undefined;
async function isFlatpak() {
  if (!desktop) return false;
  flatpak ??= await desktop.integration.isFlatpak
    .query()
    .catch(() => undefined);
  // No answer yet: check the file anyway rather than skip the check.
  return flatpak ?? true;
}
