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

// The shared app (`apps/universal/app/src`) and a client's app folder
// (`web/src`, `desktop/src/app`) are one tree, laid over each other: a file
// lives in exactly one of them, and every relative import resolves in the
// importer's own folder first and in the other one second. So shared code
// imports a per-target file (`../common/db`) by the same path it always did,
// and a per-target file imports a shared one the same way. Bare imports from
// shared code resolve as if made from the client, out of its node_modules.
//
// TypeScript does the same with `rootDirs`; this module does it for Vite
// (web build, dev server and Vitest) and Metro (desktop).

const fs = require("fs");
const path = require("path");

const SHARED_ROOT = path.resolve(__dirname, "../src");

function createOverlay(targetRoot) {
  targetRoot = path.resolve(targetRoot);
  const inside = (file, root) => file.startsWith(root + path.sep);

  /** The same path in the other tree, or null for a path in neither. */
  function mirror(file) {
    if (inside(file, SHARED_ROOT))
      return path.join(targetRoot, path.relative(SHARED_ROOT, file));
    if (inside(file, targetRoot))
      return path.join(SHARED_ROOT, path.relative(targetRoot, file));
    return null;
  }

  const isShared = (file) => inside(file, SHARED_ROOT);
  const isRelative = (spec) =>
    spec === "." || spec === ".." || spec.startsWith("./") || spec.startsWith("../");
  const clean = (id) => id.split("?")[0];

  function vite() {
    return {
      name: "universal-app-overlay",
      enforce: "pre",
      async resolveId(source, importer, options) {
        if (!importer || source.startsWith("\0") || importer.startsWith("\0"))
          return null;
        const from = clean(importer);
        const opts = { ...options, skipSelf: true };
        if (isRelative(source)) {
          const other = mirror(path.resolve(path.dirname(from), source));
          if (!other) return null;
          const own = await this.resolve(source, importer, opts);
          if (own) return own;
          return this.resolve(other, importer, opts);
        }
        if (isShared(from) && !path.isAbsolute(source)) {
          return this.resolve(source, mirror(from), opts);
        }
        return null;
      }
    };
  }

  /** Wraps a Metro `resolveRequest`. */
  function metro(resolveRequest) {
    return (context, moduleName, platform) => {
      const from = context.originModulePath;
      if (isRelative(moduleName)) {
        const other = mirror(path.resolve(path.dirname(from), moduleName));
        if (other) {
          try {
            return resolveRequest(context, moduleName, platform);
          } catch (error) {
            try {
              return resolveRequest(context, other, platform);
            } catch {
              throw error;
            }
          }
        }
      } else if (isShared(from) && !path.isAbsolute(moduleName)) {
        context = { ...context, originModulePath: mirror(from) };
      }
      return resolveRequest(context, moduleName, platform);
    };
  }

  return { root: targetRoot, sharedRoot: SHARED_ROOT, mirror, isShared, vite, metro };
}

/** Every file of the shared tree, relative to it (for tools that walk sources). */
function sharedFiles(filter = () => true) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (filter(p)) out.push(p);
    }
  };
  walk(SHARED_ROOT);
  return out;
}

module.exports = { SHARED_ROOT, createOverlay, sharedFiles };
