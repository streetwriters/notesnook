import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readdir, readFile, writeFile, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
if (!process.argv[2]) throw Error("Indica una cartella di destinazione vuota.");
const out = resolve(process.argv[2]);
await mkdir(out, { recursive: true });
if ((await readdir(out)).length) throw Error("La destinazione deve essere vuota.");
const plugin = join(out, "appojournal");
await mkdir(plugin);

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", ...options });
  if (result.error || result.status !== 0)
    throw result.error || Error("Comando non riuscito: " + command);
}

// Il sorgente pubblicato deve corrispondere al codice usato dalla build.
// I file locali non registrati in Git non entrano mai nell'archivio.
run("git", ["diff", "--quiet", "HEAD", "--"]);
run(process.execPath, [
  join(root, "node_modules/typescript/bin/tsc"), "--noCheck", "--declaration", "false",
  "--module", "esnext", "--moduleResolution", "Bundler", "--outDir", "dist/esm"
], { cwd: join(root, "packages/editor") });
await writeFile(join(root, "packages/editor/dist/esm/package.json"), '{"type":"module"}\n');

run(process.execPath, [
  join(root, "apps/web/node_modules/vite/bin/vite.js"), "build",
  "--outDir", join(plugin, "dist")
], {
  cwd: join(root, "apps/web"),
  env: { ...process.env, PLATFORM: "web", HQ_RELEASE: "0", WORDPRESS_RELEASE: "1", PUBLIC_URL: "" }
});
await copyFile(join(root, "deploy/wordpress/appojournal.php"), join(plugin, "appojournal.php"));

const temp = await mkdtemp(join(tmpdir(), "appojournal-source-"));
try {
  const tar = join(temp, "source.tar");
  // Il fork mantiene il web e il servizio HQ. Escludere gli artefatti mobili
  // precompilati riduce il pacchetto senza omettere il sorgente della build web.
  run("git", ["archive", "--format=tar", "--output=" + tar, "HEAD", "--",
    "apps/web", "apps/desktop", "packages", "servers/sync", "scripts",
    "deploy/wordpress", "package.json", "package-lock.json", "tsconfig.json",
    "LICENSE", "README.md", "README-HQ.md", "README-WORDPRESS.md",
    "CLOUDFLARE-HQ.md", ".npmrc", ".prettierrc.js"]);
  const source = join(temp, "appojournal-source");
  await mkdir(source);
  run("tar", ["-xf", tar, "-C", source]);

  const textExtensions = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".md", ".php", ".html", ".json", ".toml", ".yml", ".yaml", ".sh", ".txt"]);
  async function sanitize(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) {
        await sanitize(file);
        continue;
      }
      // Le configurazioni locali e le chiavi non sono materiale di rilascio.
      if (/(^|\.)env($|\.)|^\.dev\.vars|\.(pem|key|p12|pfx|crt)$/i.test(entry.name)) {
        await rm(file);
        continue;
      }
      if (!textExtensions.has(extname(entry.name)) || entry.name.endsWith(".lock")) continue;
      let content = await readFile(file, "utf8");
      // Il binding sostituisce l'indirizzo reale soltanto nella copia pubblica.
      if (file.endsWith("/servers/sync/pages-hq.ts"))
        content = content.replace(/ADMIN_EMAIL: "[^"]+"/, "ADMIN_EMAIL: env.ADMIN_EMAIL");
      content = content.replace(/[\w.+-]+@(?:proton\.me|digireale\.com|marcocostanzo\.com)/gi, "admin@example.com");
      await writeFile(file, content);
    }
  }
  await sanitize(source);
  run("zip", ["-qr", join(plugin, "source.zip"), "appojournal-source"], { cwd: temp });
} finally {
  await rm(temp, { recursive: true, force: true });
}
console.log("Plugin pronto in " + plugin);
