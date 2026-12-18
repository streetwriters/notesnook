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

import { tryParse } from "./parse";

/**
 * localStorage is never encrypted, and it survives locking and reloads.
 * Values tied to a specific note or file (scroll position, cursor position,
 * PDF view state) would reveal which notes exist and when they were opened,
 * so they are kept in memory only and dropped when the journal locks.
 */
const PRIVATE_KEY_PATTERNS = [
  /:scroll-position$/,
  /:selection$/,
  /^pdf:config:/
];
const memoryOnly = new Map<string, string>();

export function isPrivateKey(key: string) {
  return PRIVATE_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

// Remove anything older versions wrote to localStorage.
(function purgePrivateKeys() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; ++i) {
      const key = window.localStorage.key(i);
      if (key && isPrivateKey(key)) keys.push(key);
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // localStorage may be unavailable (e.g. some private modes).
  }
})();

function set<T>(key: string, value: T) {
  if (isPrivateKey(key)) memoryOnly.set(key, JSON.stringify(value));
  else window.localStorage.setItem(key, JSON.stringify(value));
  return value;
}

function get<T>(key: string, def?: T): T {
  const value = isPrivateKey(key)
    ? memoryOnly.get(key) ?? null
    : window.localStorage.getItem(key);
  if (!value && def !== undefined) return def;
  return value ? tryParse(value) : def;
}

function remove(key: string) {
  memoryOnly.delete(key);
  window.localStorage.removeItem(key);
}

function clear() {
  memoryOnly.clear();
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

function logout() {
  const toKeep = [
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
  const vals = {} as Record<string, any>;

  for (const keep of toKeep) {
    const val = get(keep);
    if (val !== undefined) vals[keep] = val;
  }

  clear();

  for (const key in vals) {
    set(key, vals[key]);
  }
}

const Config = { set, get, clear, all, has, remove, logout };
export default Config;
