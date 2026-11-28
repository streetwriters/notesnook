#!/usr/bin/env node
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

/**
 * Checks app/SHARING.md against the client folders (criterion: no file exists
 * in both clients' app folders with the same content, and every per-target
 * file is listed in SHARING.md). Exits 1 when:
 *  - a path exists in both `web/src` and `desktop/src/app` with identical content
 *    (it belongs in `app/src`), or
 *  - a file in a client folder that is not in `app/src` is not covered by
 *    SHARING.md (by its path or by one of its globs).
 *
 * Run from the repo root: `node apps/universal/app/tools/check-sharing.mjs`.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const universal = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const web = path.join(universal, "web/src");
const desktop = path.join(universal, "desktop/src/app");
const shared = path.join(universal, "app/src");
const sharing = fs.readFileSync(path.join(universal, "app/SHARING.md"), "utf8");

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
const index = (dir) =>
  new Map(
    walk(dir).map((file) => [
      path.relative(dir, file).split(path.sep).join("/"),
      file
    ])
  );
const hash = (file) =>
  crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

// SHARING.md lists per-target files by path or glob, with `{a,b}` alternatives.
const tokens = [...sharing.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
function expandBraces(glob) {
  const m = glob.match(/\{([^{}]+)\}/);
  if (!m) return [glob];
  return m[1]
    .split(",")
    .flatMap((alt) =>
      expandBraces(
        glob.slice(0, m.index) + alt + glob.slice(m.index + m[0].length)
      )
    );
}
const toRegExp = (glob) => {
  let re = glob
    .replace(/\*\*\//g, "\u0001")
    .replace(/\*\*/g, "\u0002")
    .replace(/\*/g, "\u0003");
  re = re.replace(/[.+^$()|\\[\]?]/g, "\\$&");
  re = re
    .replace(/\u0001/g, "(?:.*/)?")
    .replace(/\u0002/g, ".*")
    .replace(/\u0003/g, "[^/]*");
  return new RegExp(`^${re}$`);
};
const patterns = tokens.flatMap(expandBraces).map(toRegExp);
const isListed = (file) =>
  tokens.includes(file) || patterns.some((re) => re.test(file));

const webFiles = index(web);
const desktopFiles = index(desktop);
const sharedFiles = index(shared);

const problems = [];
const paired = [...webFiles.keys()].filter((k) => desktopFiles.has(k));
const same = paired.filter(
  (k) => hash(webFiles.get(k)) === hash(desktopFiles.get(k))
);
for (const k of same)
  problems.push(
    `${k}: identical in web/src and desktop/src/app (move it to app/src)`
  );

for (const [label, files] of [
  ["web/src", webFiles],
  ["desktop/src/app", desktopFiles]
]) {
  for (const k of files.keys()) {
    if (sharedFiles.has(k)) continue;
    if (!isListed(k))
      problems.push(`${label}/${k}: not listed in app/SHARING.md`);
  }
}

const unlisted = problems.length;
console.log(`app/src: ${sharedFiles.size} shared files`);
console.log(`paired by path: ${paired.length}, identical: ${same.length}`);
console.log(
  `web-only: ${
    [...webFiles.keys()].filter((k) => !desktopFiles.has(k)).length
  }, desktop-only: ${
    [...desktopFiles.keys()].filter((k) => !webFiles.has(k)).length
  }`
);
if (unlisted) {
  console.log(problems.join("\n"));
  process.exit(1);
}
console.log("every per-target file is listed in app/SHARING.md");
