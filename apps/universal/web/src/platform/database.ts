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

import type { Dialect, Driver } from "@streetwriters/kysely";
import {
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler
} from "@streetwriters/kysely";
import { EventSourcePolyfill } from "event-source-polyfill";
import type { DatabaseHost, DialectOptions } from "../../../app/src/platform";
import { isFeatureSupported } from "../utils/feature-check";
import { compression } from "./compression";
import { once } from "./lazy";

// The wa-sqlite drivers, the key-store and the storage (openpgp, the crypto
// worker) load when the database opens, not with the app's entry chunk.
const sqlite = once(() => import("../common/sqlite"));
const keyStore = once(() => import("../interfaces/key-store"));

/**
 * Several tabs share one database through a SharedWorker when the browser has
 * OPFS; without it each tab opens its own copy in IndexedDB.
 */
function isMultiTab() {
  return !!globalThis.SharedWorker && isFeatureSupported("opfs");
}

/**
 * A driver that loads the wa-sqlite driver in `init()` and then calls it
 * directly. The multi-tab driver lets its migration take the connection
 * first only if no other query's `acquireConnection` runs in between, so
 * the calls after `init()` must not wait on an extra promise.
 */
function lazyDriver(load: () => Promise<Driver>): Driver {
  const loaded = once(load);
  let driver: Driver | undefined;
  const get = () => {
    if (!driver) throw new Error("Driver not initialized.");
    return driver;
  };
  return {
    async init() {
      driver = await loaded();
      await driver.init();
    },
    acquireConnection: () => get().acquireConnection(),
    beginTransaction: (connection, settings) =>
      get().beginTransaction(connection, settings),
    commitTransaction: (connection) => get().commitTransaction(connection),
    rollbackTransaction: (connection) => get().rollbackTransaction(connection),
    releaseConnection: (connection) => get().releaseConnection(connection),
    destroy: async () => driver?.destroy(),
    // `delete` runs on a fresh, uninitialized driver (see `databaseHost.delete`)
    delete: async () => (await loaded()).delete()
  };
}

function createDialect({ name, encrypted, init }: DialectOptions): Dialect {
  const options = {
    name,
    encrypted,
    async: !isFeatureSupported("opfs"),
    init,
    multiTab: isMultiTab()
  };
  return {
    createDriver: () =>
      lazyDriver(async () =>
        (await sqlite()).createDialect(options).createDriver()
      ),
    createAdapter: () => new SqliteAdapter(),
    createIntrospector: (db) => new SqliteIntrospector(db),
    createQueryCompiler: () => new SqliteQueryCompiler()
  };
}

export const databaseHost: DatabaseHost = {
  createDialect,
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
    const [{ NNStorage }, { useKeyStore }] = await Promise.all([
      import("../interfaces/storage"),
      keyStore()
    ]);
    const storage = new NNStorage(
      "Notesnook",
      () => useKeyStore.getState(),
      persistence
    );
    await storage.migrate();
    return storage;
  },
  async getDatabaseKey() {
    const { deriveKey, useKeyStore } = await keyStore();
    let databaseKey = await useKeyStore.getState().getValue("databaseKey");
    if (!databaseKey) {
      const { generatePassword } = await import("../utils/password-generator");
      databaseKey = await deriveKey(generatePassword());
      await useKeyStore.getState().setValue("databaseKey", databaseKey);
    }
    return databaseKey;
  },
  disableAppLock: async () =>
    (await keyStore()).useKeyStore.getState().disable(),
  async delete() {
    const driver = createDialect({
      name: "notesnook",
      encrypted: true
    }).createDriver();
    await driver.delete();
  },
  eventSource: EventSourcePolyfill,
  compression
};
