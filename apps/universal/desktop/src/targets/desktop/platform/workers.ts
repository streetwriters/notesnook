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

import { Worker } from "@ammarahmed/react-native-workers";
import type { Workers } from "../../../../../app/src/platform";
import { networkCheck } from "./workers/network-check.module";
import { taskScheduler } from "./workers/task-scheduler.module";

export const workers: Workers = {
  createTaskScheduler(onEvent) {
    const worker = new Worker("./workers/task-scheduler.worker");
    const remote = taskScheduler.host(worker, {});
    remote.on("task", onEvent);
    const ready = remote.$ready();
    return {
      registerTask: async (id, pattern) => {
        await ready;
        return remote.registerTask(id, pattern);
      },
      stop: async (id) => {
        await ready;
        return remote.stop(id);
      },
      stopAll: async () => {
        await ready;
        return remote.stopAll();
      },
      stopAllWithPrefix: async (prefix) => {
        await ready;
        return remote.stopAllWithPrefix(prefix);
      },
      terminate: () => worker.terminate()
    };
  },
  createNetworkCheck() {
    const worker = new Worker("./workers/network-check.worker", { nativeModules: true });
    const remote = networkCheck.host(worker, {});
    const ready = remote.$ready();
    return {
      waitForInternet: async () => {
        await ready;
        return remote.waitForInternet();
      },
      terminate: () => worker.terminate()
    };
  }
};
