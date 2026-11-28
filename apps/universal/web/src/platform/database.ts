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

import { EventSourcePolyfill } from "event-source-polyfill";
import type { DatabaseHost } from "../../../app/src/platform";
import { createDialect } from "../common/sqlite";
import { NNStorage } from "../interfaces/storage";
import { deriveKey, useKeyStore } from "../interfaces/key-store";
import { isFeatureSupported } from "../utils/feature-check";
import { generatePassword } from "../utils/password-generator";
import { compression } from "./compression";

/**
 * Several tabs share one database through a SharedWorker when the browser has
 * OPFS; without it each tab opens its own copy in IndexedDB.
 */
function isMultiTab() {
  return !!globalThis.SharedWorker && isFeatureSupported("opfs");
}

export const databaseHost: DatabaseHost = {
  createDialect: ({ name, encrypted, init }) =>
    createDialect({
      name,
      encrypted,
      async: !isFeatureSupported("opfs"),
      init,
      multiTab: isMultiTab()
    }),
  get journalMode() {
    return isFeatureSupported("opfs") ? "WAL" : "MEMORY";
  },
  get lockingMode() {
    return isFeatureSupported("opfs") ? "exclusive" : "normal";
  },
  get skipInitialization() {
    return isMultiTab();
  },
  async createStorage(persistence) {
    const storage = new NNStorage(
      "Notesnook",
      () => useKeyStore.getState(),
      persistence
    );
    await storage.migrate();
    return storage;
  },
  async getDatabaseKey() {
    let databaseKey = await useKeyStore.getState().getValue("databaseKey");
    if (!databaseKey) {
      databaseKey = await deriveKey(generatePassword());
      await useKeyStore.getState().setValue("databaseKey", databaseKey);
    }
    return databaseKey;
  },
  disableAppLock: () => useKeyStore.getState().disable(),
  async delete() {
    const driver = createDialect({
      name: "notesnook",
      encrypted: true,
      async: !isFeatureSupported("opfs"),
      multiTab: isMultiTab()
    }).createDriver();
    await driver.delete();
  },
  eventSource: EventSourcePolyfill,
  compression
};
