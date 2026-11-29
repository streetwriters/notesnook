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

import { MMKVLoader } from "react-native-mmkv-storage";
import type { Config } from "../../../../../app/src/platform";
import { tryParse } from "../../../app/utils/parse";
import { stringifyJsonOnly } from "../../../shared/kv-codec";
import { KEPT_ON_LOGOUT } from "../../../shared/storage-constants";

const storage = new MMKVLoader()
  .withInstanceID("notesnook_config")
  .disableIndexing()
  .initialize();

// MMKV lists its keys only asynchronously, but `has` must answer at once, so
// the keys are read once at start-up and kept in step by every write.
const keys = new Set<string>();
const loaded = (async () => {
  for (const key of (await storage.indexer.getKeys()) ?? []) keys.add(key);
})();
loaded.catch(() => {});

function set<T>(key: string, value: T) {
  storage.setString(key, stringifyJsonOnly(value));
  keys.add(key);
  return value;
}

function get<T>(key: string, def?: T): T {
  const value = storage.getString(key);
  if (!value && def !== undefined) return def;
  return value ? tryParse(value) : (def as T);
}

export const config: Config = {
  set,
  get,
  has(predicate) {
    for (const key of keys) if (predicate(key)) return true;
    return false;
  },
  remove: (key) => {
    storage.removeItem(key);
    keys.delete(key);
  },
  clear: () => {
    storage.clearStore();
    keys.clear();
  },
  logout() {
    const kept: Record<string, unknown> = {};
    for (const key of KEPT_ON_LOGOUT) {
      const value = get(key);
      if (value !== undefined) kept[key] = value;
    }
    storage.clearStore();
    keys.clear();
    for (const key in kept) set(key, kept[key]);
  }
};
