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

import type { Config } from "../../../app/src/platform";
import { tryParse } from "../utils/parse";

// Settings live in localStorage, each under its own key, as JSON.

function set<T>(key: string, value: T) {
  window.localStorage.setItem(key, JSON.stringify(value));
  return value;
}

function get<T>(key: string, def?: T): T {
  const value = window.localStorage.getItem(key);
  if (!value && def !== undefined) return def;

  return value ? tryParse(value) : (def as T);
}

function remove(key: string) {
  window.localStorage.removeItem(key);
}

function clear() {
  window.localStorage.clear();
}

function all<T>(): Record<string, T> {
  const data: Record<string, T> = {};
  for (let i = 0; i < window.localStorage.length; ++i) {
    const key = window.localStorage.key(i);
    if (!key) continue;
    data[key] = get(key);
  }
  return data;
}

function has(predicate: (key: string) => boolean) {
  for (let i = 0; i < window.localStorage.length; ++i) {
    const key = window.localStorage.key(i);
    if (!key) continue;
    if (predicate(key)) return true;
  }
  return false;
}

/** What survives a logout. */
const KEPT_ON_LOGOUT = [
  "editorConfig",
  "backupStorageLocation",
  "serverUrls",
  "corsProxy",
  "theme:light",
  "theme:dark",
  "colorScheme",
  "followSystemTheme",
  "doubleSpacedLines",
  "appLanguage"
];

function logout() {
  const vals = {} as Record<string, unknown>;
  for (const keep of KEPT_ON_LOGOUT) {
    const val = get(keep);
    if (val !== undefined) vals[keep] = val;
  }

  clear();

  for (const key in vals) {
    set(key, vals[key]);
  }
}

export const config: Config & {
  all: typeof all;
  has: typeof has;
} = { set, get, clear, all, has, remove, logout };
