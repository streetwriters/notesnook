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

import { APPO_CODENAME_FIRST_VERSION, APPO_CODENAMES } from "./appo-codenames";

/**
 * Appojournal's own version, shown in the top bar and on the unlock screen
 * so it is easy to see which build is loaded. Raise it by 0.01 in every
 * pull request; the code name follows from the version (appo-codenames.ts).
 */
export const APPO_VERSION = "1.25";

/** The WordPress package is isolated from HQ data and opens local journals. */
export const ONLINE_JOURNALS_ENABLED =
  !(typeof IS_WORDPRESS_RELEASE !== "undefined" && IS_WORDPRESS_RELEASE);

/** Code name of the running version (one motivational word), if any. */
export function appoCodename(): string | undefined {
  const index =
    Math.round(parseFloat(APPO_VERSION) * 100) -
    Math.round(parseFloat(APPO_CODENAME_FIRST_VERSION) * 100);
  return APPO_CODENAMES[index];
}

/** "v1.09 · f38c15b": version and the commit it was built from. */
export function appoVersionLabel() {
  const hash = typeof GIT_HASH === "string" ? GIT_HASH : "";
  return `v${APPO_VERSION}${hash && hash !== "gitless" ? ` · ${hash}` : ""}`;
}
