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

import { test, expect, vi, beforeEach, afterEach } from "vitest";
import type { TaskScheduler } from "../src/utils/task-scheduler.worker";

const DAILY_AT_8AM = "0 0 8 * * *";

let scheduler: TaskScheduler;
const postMessage = vi.fn();

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  postMessage.mockReset();
  vi.stubGlobal("postMessage", postMessage);
  vi.doMock("comlink", () => ({
    expose: (module: TaskScheduler) => (scheduler = module)
  }));
});

afterEach(() => {
  scheduler.stopAll();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function runs() {
  return postMessage.mock.calls.filter(([data]) => data.type === "task-run");
}

test("task should run on time after the clock is moved back", async () => {
  vi.setSystemTime(new Date(2026, 0, 1, 10, 0));
  await import("../src/utils/task-scheduler.worker");
  scheduler.registerTask("backup", DAILY_AT_8AM);

  vi.setSystemTime(new Date(2026, 0, 2, 7, 58));
  await vi.advanceTimersByTimeAsync(5 * 60 * 1000);

  expect(runs()).toHaveLength(1);
});

test("task due while the clock jumped forward should run once", async () => {
  vi.setSystemTime(new Date(2026, 0, 1, 7, 0));
  await import("../src/utils/task-scheduler.worker");
  scheduler.registerTask("backup", DAILY_AT_8AM);

  vi.setSystemTime(new Date(2026, 0, 1, 9, 0));
  await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000);

  expect(runs()).toHaveLength(1);
});
