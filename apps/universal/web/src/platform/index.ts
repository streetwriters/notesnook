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

/**
 * The web app's implementation of the `@platform` contracts
 * (apps/universal/app/src/platform), built from the web app's own code.
 */
import type * as Contract from "../../../app/src/platform";
import { attachmentFiles } from "./attachment-files";
import { clipboard } from "./clipboard";
import { compression } from "./compression";
import { config } from "./config";
import { crypto } from "./crypto";
import { databaseHost } from "./database";
import { environment } from "./environment";
import { files } from "./files";
import { history } from "./history";
import { imageCompressor } from "./image-compressor";
import { integration } from "./integration";
import { keyboard } from "./keyboard";
import { kvStore } from "./kv-store";
import { lifecycle } from "./lifecycle";
import { notifications } from "./notifications";
import { safeStorage } from "./safe-storage";
import { shell } from "./shell";
import { spellChecker } from "./spell-checker";
import { updater } from "./updater";
import { webauthn } from "./webauthn";
import { windowControls } from "./window";
import { workers } from "./workers";

export {
  attachmentFiles,
  clipboard,
  compression,
  config,
  crypto,
  databaseHost,
  environment,
  files,
  history,
  imageCompressor,
  integration,
  keyboard,
  kvStore,
  lifecycle,
  notifications,
  safeStorage,
  shell,
  spellChecker,
  updater,
  webauthn,
  windowControls,
  workers
};

export type * from "../../../app/src/platform";

// Fails to type-check when a service is missing or doesn't match its contract.
export const contract: typeof Contract = {
  attachmentFiles,
  clipboard,
  compression,
  config,
  crypto,
  databaseHost,
  environment,
  files,
  history,
  imageCompressor,
  integration,
  keyboard,
  kvStore,
  lifecycle,
  notifications,
  safeStorage,
  shell,
  spellChecker,
  updater,
  webauthn,
  windowControls,
  workers
};
