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

import { workers, type WorkerHandle } from "@platform";
import type { TaskSchedulerModule } from "../workers/task-scheduler";
import { showToast } from "./toast";
import { logger } from "./logger";
import { validate } from "cronosjs";
import { strings } from "@notesnook/intl";

let scheduler: WorkerHandle<TaskSchedulerModule> | undefined;
// What to do when a task runs, by the task's id.
const actions = new Map<string, () => void>();

function init() {
  scheduler ??= workers.createTaskScheduler((event) => {
    switch (event.type) {
      case "task-run":
        actions.get(event.id)?.();
        break;
      case "task-stop":
      case "task-end":
        actions.delete(event.id);
        break;
    }
  });
  return scheduler;
}

export class TaskScheduler {
  static async register(id: string, time: string, action: () => void) {
    if (!validate(time)) {
      logger.error(`Invalid cron expression: ${time}`);
      return;
    }

    const worker = init();
    actions.set(id, action);
    try {
      await worker.registerTask(id, time);
    } catch (e) {
      actions.delete(id);
      showToast(
        "error",
        `${strings.failedToRegisterTask()}: ${
          (e as Error).message
        } (cron: ${time})`
      );
    }
  }

  static async stop(id: string) {
    await scheduler?.stop(id);
    actions.delete(id);
  }

  static async stopAll() {
    await scheduler?.stopAll();
    scheduler?.terminate();
    scheduler = undefined;
    actions.clear();
  }

  static async stopAllWithPrefix(prefix: string) {
    await scheduler?.stopAllWithPrefix(prefix);
    for (const id of [...actions.keys()])
      if (id.startsWith(prefix)) actions.delete(id);
  }
}
