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
 * build only has access to ~/Documents/Notesnook). Chromium still hands us
 * a `File` for it, but with `size` 0, and reading it throws `NotFoundError`.
 * Files picked through the file chooser come through the document portal
 * and are readable, so this only ever flags dropped/pasted files.
 *
 * Outside Flatpak this always returns false without touching the file.
 * Whether we're in Flatpak is asked of the desktop app itself (not taken
 * from callers or the settings store, which reads false until it loads).
 */
export async function isUnreadableInSandbox(file: File): Promise<boolean> {
  if (!(await isFlatpak())) return false;
  // A file the sandbox can't see always reports size 0, so any non-empty
  // file is readable and we skip the extra read.
  if (file.size > 0) return false;
  try {
    await file.arrayBuffer();
    return false;
  } catch {
    return true;
  }
}

let flatpak: Promise<boolean> | undefined;
function isFlatpak(): Promise<boolean> {
  if (!desktop) return Promise.resolve(false);
  if (flatpak) return flatpak;
  const answer = desktop.integration.isFlatpak.query().then(
    (value: boolean | undefined) => !!value,
    () => {
      // Without an answer, still check the file rather than skip the check,
      // and ask again next time instead of caching the failure.
      flatpak = undefined;
      return true;
    }
  );
  flatpak = answer;
  return answer;
}

export function unreadableInSandboxMessage(file: File) {
  return `Notesnook can't read "${file.name}". The Flatpak version can't open files dragged or pasted from outside the app. Add it from the editor's + menu > Attachment instead.`;
}
