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

import { CronosExpression, CronosTask } from "cronosjs";

// The work of the task-scheduler worker. Each target runs it in its own kind of
// worker (a web worker, a react-native-workers runtime) and hands it a way to
// report what the tasks do.
export type TaskSchedulerEvent = {
  type: "task-run" | "task-stop" | "task-end";
  id: string;
};

export function createTaskSchedulerModule(
  emit: (event: TaskSchedulerEvent) => void
) {
  const running: Record<string, CronosTask> = {};
  const module = {
    registerTask: async (id: string, pattern: string) => {
      if (running[id]) module.stop(id);

      const expression = CronosExpression.parse(pattern, { strict: true });
      const task = new CronosTask(expression);

      task
        .on("started", () => {
          running[id] = task;
        })
        .on("run", () => emit({ type: "task-run", id }))
        .on("stopped", () => emit({ type: "task-stop", id }))
        .on("ended", () => {
          emit({ type: "task-end", id });
          delete running[id];
        })
        .start();
    },
    stop: (id: string) => {
      if (running[id] && running[id].isRunning) {
        running[id].stop();
        delete running[id];
      }
    },
    stopAllWithPrefix: (prefix: string) => {
      for (const id in running) {
        if (id.startsWith(prefix)) module.stop(id);
      }
    },
    stopAll: () => {
      for (const id in running) module.stop(id);
    }
  };
  return module;
}

export type TaskSchedulerModule = ReturnType<typeof createTaskSchedulerModule>;
