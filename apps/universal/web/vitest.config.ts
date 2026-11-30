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

import { defineConfig } from "vitest/config";
import path from "path";
import { createOverlay } from "../app/tools/overlay.cjs";

export default defineConfig({
  // src and the shared ../app/src are one tree (../app/tools/overlay.cjs)
  plugins: [createOverlay(path.join(__dirname, "src")).vite()],
  resolve: {
    alias: [
      {
        find: /^@notesnook\/ui-kit\/(shared\/.*)$/,
        replacement: path.join(__dirname, "../../../packages/ui/src/kit") + "/$1"
      },
      {
        find: /^@notesnook\/ui-kit$/,
        replacement: path.join(__dirname, "../../../packages/ui/src/kit/web/index.ts")
      },
      {
        find: /^@platform$/,
        replacement: path.join(
          __dirname,
          "../../../packages/ui/src/kit/web/embedded-platform.ts"
        )
      },
      {
        find: /^@platform\/config$/,
        replacement: path.join(__dirname, "src/platform/config.ts")
      }
    ]
  },
  test: {
    environment: "happy-dom",
    dir: "./__tests__/"
  }
});
