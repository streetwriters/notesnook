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

import type { NetworkCheckModule } from "../workers/network-check.worker";
import type {
  TaskSchedulerEvent,
  TaskSchedulerModule
} from "../workers/task-scheduler";

/**
 * Background workers: work that runs off the main thread (a web worker on the
 * web, a react-native-workers runtime on desktop). What a worker does lives in
 * `app/src/workers`; a target decides how it is started and talked to.
 *
 * Work that talks to a server (the network check) runs in a worker too: a native
 * worker has `fetch` (react-native-workers' `webGlobals`).
 */
export interface Workers {
  /**
   * Starts a worker that runs cron tasks. `onEvent` hears when a task runs,
   * is stopped or ends.
   */
  createTaskScheduler(
    onEvent: (event: TaskSchedulerEvent) => void
  ): WorkerHandle<TaskSchedulerModule>;
  /** Starts a worker that polls the server until it answers (see `waitForInternet`). */
  createNetworkCheck(): WorkerHandle<NetworkCheckModule>;
}

/** The module a worker runs, with every call turned async, and a way to stop it. */
export type WorkerHandle<T> = {
  [K in keyof T]: T[K] extends (...args: infer A) => infer R
    ? (...args: A) => Promise<Awaited<R>>
    : never;
} & { terminate(): void };
