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
 * Edits are saved a moment after the last keystroke. The app reloads the
 * page when it locks (on idle, or as soon as the tab is hidden with the
 * "immediately" setting), and a mobile browser can freeze a hidden tab at
 * any time. Either can drop an edit that was still waiting to be saved.
 *
 * Saves scheduled through `debounceSave` are tracked here, so they can be
 * written right away with `flushPendingSaves`: before locking, and as soon
 * as the page is hidden.
 */

type Pending = { timeout: ReturnType<typeof setTimeout>; run: () => void };

const pending = new Map<string, Pending>();
const inflight = new Set<Promise<unknown>>();
let lastScheduledSaveAt = 0;

export function pendingSaveActivity() {
  return {
    lastScheduledSaveAt,
    pending: pending.size > 0 || inflight.size > 0
  };
}

function track(result: unknown) {
  const promise = Promise.resolve(result).catch(() => {});
  inflight.add(promise);
  promise.finally(() => inflight.delete(promise));
}

/**
 * Like `debounceWithId`: calls with the same id within `waitFor` ms are
 * merged into the last one; calls with different ids are all kept.
 */
export function debounceSave<Args extends unknown[]>(
  scope: string,
  func: (...args: Args) => unknown,
  waitFor: number
) {
  return (id: string | number, ...args: Args) => {
    lastScheduledSaveAt = Date.now();
    const key = `${scope}:${id}`;
    const existing = pending.get(key);
    if (existing) clearTimeout(existing.timeout);
    const run = () => {
      pending.delete(key);
      track(func(...args));
    };
    pending.set(key, { timeout: setTimeout(run, waitFor), run });
  };
}

/** Starts every waiting save now and waits for all saves to finish. */
export async function flushPendingSaves(timeoutMs = 3000) {
  for (const entry of Array.from(pending.values())) {
    clearTimeout(entry.timeout);
    entry.run();
  }
  if (inflight.size === 0) return;
  await Promise.race([
    Promise.allSettled(Array.from(inflight)),
    new Promise((resolve) => setTimeout(resolve, timeoutMs))
  ]);
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushPendingSaves();
  });
  window.addEventListener("pagehide", () => flushPendingSaves());
}
