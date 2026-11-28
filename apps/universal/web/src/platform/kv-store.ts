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

import type { KVStore, KVStoreFactory } from "../../../app/src/platform";
import { IndexedDBKVStore } from "../interfaces/key-value";

/**
 * `create("<database>-<store>")` opens the IndexedDB database `<database>-<store>`
 * with one object store named `<store>`, the layout the key-store has always
 * used (`notesnook-metadata` / `metadata`, `notesnook-secrets` / `secrets`).
 */
export const kvStore: KVStoreFactory = {
  create(name) {
    const storeName = name.slice(name.lastIndexOf("-") + 1) || name;
    const store = new IndexedDBKVStore(name, storeName);
    return {
      get: <T>(key: string) => store.get<T>(key),
      set: (key, value) => store.set(key, value),
      delete: (key) => store.delete(key),
      keys: () => store.keys()
    } satisfies KVStore;
  }
};
