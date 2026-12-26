import { build } from "esbuild";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const versionSource = await readFile(join(root, "apps/web/src/common/appo-version.ts"), "utf8");
const version = versionSource.match(/export const APPO_VERSION = "([\d.]+)";/)?.[1];
if (!version) throw Error("Versione Appojournal non riconosciuta.");
const out = resolve(process.argv[2] || join(root, "build", "hq-" + version));
await mkdir(out, { recursive: true });
if ((await readdir(out)).length) throw Error("La cartella di destinazione deve essere vuota: " + out);

// The web app imports the editor package from dist/esm.
const editorDir = join(root, "packages/editor");
const editor = spawnSync(process.execPath, [
  join(root, "node_modules/typescript/bin/tsc"), "--noCheck", "--declaration", "false",
  "--module", "esnext", "--moduleResolution", "Bundler", "--outDir", "dist/esm"
], { cwd: editorDir, stdio: "inherit" });
if (editor.error || editor.status !== 0) throw editor.error || Error("Build dell’editor non riuscita.");
await writeFile(join(editorDir, "dist/esm/package.json"), '{"type":"module"}\n');

const vite = spawnSync(process.execPath, [
  join(root, "apps/web/node_modules/vite/bin/vite.js"), "build", "--outDir", out
], {
  cwd: join(root, "apps/web"),
  env: { ...process.env, PLATFORM: "web", HQ_RELEASE: "1" },
  stdio: "inherit"
});
if (vite.error || vite.status !== 0) throw vite.error || Error("Build del diario non riuscita.");

const hq = join(root, "apps/web/hq");
async function bundle(entry, name) {
  const result = await build({ entryPoints: [entry], bundle: true, minify: true,
    platform: "browser", format: "esm", write: false });
  const bytes = result.outputFiles[0].contents;
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
  const file = name + "-" + hash + ".js";
  await writeFile(join(out, file), bytes);
  return "/" + file;
}
async function page(source, destination, oldScript, entry, name) {
  const script = await bundle(join(hq, entry), name);
  const html = await readFile(join(hq, source), "utf8");
  if (!html.includes(oldScript)) throw Error("Script mancante in " + source);
  await writeFile(join(out, destination), html.replace(oldScript, script).replaceAll("__APPO_VERSION__", version));
}
await page("index.html", "admin-panel.html", "/hq-admin.js", "admin.js", "hq-admin");
await page("user-recovery.html", "user-recovery.html", "/hq-user-recovery-v1.js", "user-recovery.ts", "hq-user-recovery");
await page("registration.html", "hq-registration.html", "/hq-registration-v1.js", "registration.ts", "hq-registration");
await page("first-access.html", "hq-first-access.html", "/hq-first-access.js", "first-access.ts", "hq-first-access");
await page("refresh.html", "hq-refresh.html", "/hq-refresh-v1.js", "refresh.ts", "hq-refresh");
const index = await readFile(join(out, "index.html"), "utf8");
await writeFile(join(out, "hq-launch.html"), index);
await writeFile(join(out, "app-release.json"), JSON.stringify({ version }) + "\n");
await build({ entryPoints: [join(root, "servers/sync/pages-hq.ts")],
  bundle: true, minify: true, platform: "browser", format: "esm", outfile: join(out, "_worker.js") });
for (const file of ["_headers", "_routes.json"])
  await copyFile(join(root, "servers/sync/deploy", file), join(out, file));
console.log("HQ " + version + " pronta in " + out);
