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

import { wrap } from "comlink";
import type { Workers, WorkerHandle } from "../../../app/src/platform";
import type { NetworkCheckModule } from "../../../app/src/workers/network-check.worker";
import type {
  TaskSchedulerEvent,
  TaskSchedulerModule
} from "../../../app/src/workers/task-scheduler";
import NetworkCheckWorker from "../../../app/src/workers/network-check.worker.ts?worker";
import TaskSchedulerWorker from "./workers/task-scheduler.worker.ts?worker";

export const workers: Workers = {
  createTaskScheduler(onEvent) {
    const worker = new TaskSchedulerWorker();
    // The tasks' events are plain messages beside comlink's own.
    worker.addEventListener("message", (event) => {
      const data = event.data as TaskSchedulerEvent | undefined;
      if (typeof data?.type === "string" && data.type.startsWith("task-"))
        onEvent(data);
    });
    const remote = wrap<TaskSchedulerModule>(
      worker
    ) as unknown as WorkerHandle<TaskSchedulerModule>;
    return new Proxy(remote, {
      get: (target, key) =>
        key === "terminate"
          ? () => worker.terminate()
          : (target as never)[key as never]
    });
  },
  createNetworkCheck() {
    const worker = new NetworkCheckWorker();
    const remote = wrap<NetworkCheckModule>(
      worker
    ) as unknown as WorkerHandle<NetworkCheckModule>;
    return new Proxy(remote, {
      get: (target, key) =>
        key === "terminate"
          ? () => worker.terminate()
          : (target as never)[key as never]
    });
  }
};
