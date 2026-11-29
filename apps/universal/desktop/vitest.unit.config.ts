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
  // jsdom tests transform as web modules, which only reads files the dev server
  // may serve: the kit lives in packages/ui, outside this package.
  server: { fs: { allow: ["../../.."] } },
  // The build-time globals of ../app/src/platform/globals.d.ts.
  define: { IS_TESTING: "false" },
  // src/app and the shared ../app/src are one tree (../app/tools/overlay.cjs).
  // The kit's test renderer (packages/ui) and the app under test must share one
  // React, or hooks in shared code see no dispatcher.
  resolve: { dedupe: ["react", "react-reconciler"] },
  plugins: [createOverlay(path.join(__dirname, "src/app")).vite()],
  test: {
    include: [
      "src/**/*.test.ts",
      "../app/src/**/*.test.ts",
      "scripts/**/*.test.mjs",
      "tools/web-kit-proof/**/*.test.mjs",
      "../../../packages/ui/src/kit/{contracts,desktop,web,shared}/**/*.test.ts"
    ],
    environment: "node"
  }
});
