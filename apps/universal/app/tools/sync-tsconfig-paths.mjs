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

// Shared code in app/src has no node_modules of its own: a bare import there
// (`zustand`, `@notesnook/intl`) is the client's package. Bundlers resolve it
// from the client (tools/overlay.cjs); TypeScript needs a `paths` entry in each
// client's tsconfig. This script writes those entries for every package that
// app/src imports, and with `--check` fails when one is missing.
//
//   node apps/universal/app/tools/sync-tsconfig-paths.mjs [--check]

import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appSrc = path.join(here, "../src");
const CLIENTS = [
  path.join(here, "../../web/tsconfig.json"),
  path.join(here, "../../desktop/tsconfig.json")
];
// Names every client maps itself (aliases, not packages).
const ALIASES = /^(@platform|@notesnook\/ui-kit)(\/|$)/;

/** Every bare specifier app/src imports (`zustand`, `wouter/matcher`). */
export function sharedSpecifiers() {
  const specifiers = new Set();
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(tsx?|jsx?)$/.test(e.name)) {
        const src = fs.readFileSync(p, "utf8");
        const re =
          /(?:^|\n)\s*(?:import|export)[^"';]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|(?:^|\n)\s*import\s+["']([^"']+)["']/g;
        for (const m of src.matchAll(re)) {
          const spec = m[1] || m[2] || m[3];
          if (spec.startsWith(".") || spec.startsWith("/") || ALIASES.test(spec))
            continue;
          specifiers.add(spec);
        }
      }
    }
  };
  walk(appSrc);
  return [...specifiers].sort();
}

/**
 * The `paths` entries a client lacks: each bare specifier app/src imports that
 * has no entry yet maps to the file TypeScript resolves it to from the client's
 * own src (its node_modules, `exports`, `typesVersions` and @types), so shared
 * and client code see the same declarations.
 */
export function wantedPaths(tsconfigFile) {
  const dir = path.dirname(tsconfigFile);
  const require = createRequire(path.join(dir, "package.json"));
  const ts = require("typescript");
  const { config } = ts.readConfigFile(tsconfigFile, ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, dir);
  const paths = options.paths ?? {};
  const fromClient = path.join(dir, "src", "__shared__.ts");
  const wanted = {};
  for (const spec of sharedSpecifiers()) {
    if (paths[spec]) continue;
    const { resolvedModule } = ts.resolveModuleName(spec, fromClient, options, ts.sys);
    // unresolved: declared by an ambient `declare module` of the client
    if (!resolvedModule) continue;
    const rel = path.relative(dir, resolvedModule.resolvedFileName);
    wanted[spec] = [rel.startsWith("..") ? rel : `./${rel}`];
  }
  return wanted;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const check = process.argv.includes("--check");
  let failed = false;
  for (const file of CLIENTS) {
    const wanted = wantedPaths(file);
    const missing = Object.keys(wanted);
    if (!missing.length) continue;
    if (check) {
      failed = true;
      console.error(`${path.relative(process.cwd(), file)} has no paths for: ${missing.join(", ")}`);
      continue;
    }
    const json = JSON.parse(fs.readFileSync(file, "utf8"));
    Object.assign(json.compilerOptions.paths, wanted);
    fs.writeFileSync(file, JSON.stringify(json, null, 2) + "\n");
    console.log(`${path.relative(process.cwd(), file)}: added ${missing.join(", ")}`);
  }
  if (failed) process.exit(1);
}
