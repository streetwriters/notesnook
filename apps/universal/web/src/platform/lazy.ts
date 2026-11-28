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
 * The platform is imported by the app's entry chunk (settings, lifecycle), so
 * the services built on heavy code (the database, attachments, WebAssembly
 * codecs, dialogs) load it on first use instead of at import time.
 */

/** Runs `load` once, on the first call. */
export function once<T>(load: () => Promise<T>): () => Promise<T> {
  let promise: Promise<T> | undefined;
  return () => (promise ??= load());
}

type AsyncMethods<T> = {
  [K in keyof T]: T[K] extends (...args: infer A) => Promise<infer R>
    ? (...args: A) => Promise<R>
    : never;
};

/**
 * An object whose every method waits for `load` and then calls the loaded
 * object's method of the same name. Only for objects whose methods all
 * return promises.
 */
export function lazyObject<T extends object>(
  load: () => Promise<T>,
  overrides: Partial<T> = {}
): T {
  const loaded = once(load);
  return new Proxy(overrides as T, {
    get(target, key) {
      if (key in target) return target[key as keyof T];
      // not a thenable: `await lazyObject(...)` must not call `load`
      if (key === "then") return undefined;
      return (...args: unknown[]) =>
        loaded().then((object) =>
          (object[key as keyof T] as (...args: unknown[]) => unknown).apply(
            object,
            args
          )
        );
    }
  });
}

export type { AsyncMethods };
