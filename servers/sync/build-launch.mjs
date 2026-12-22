import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

// Generate a fresh app shell at a URL excluded by older service workers.
// Usage: node servers/sync/build-launch.mjs <web release directory>
const directory = process.argv[2];
if (!directory) throw Error("Specify the web release directory");
const index = await readFile(resolve(directory, "index.html"), "utf8");
if (!index.includes("<head>")) throw Error("Missing document head");

await writeFile(
  resolve(directory, "hq-launch.html"),
  index.replace("<head>", '<head>\n    <script src="/hq-launch-v1.js"></script>')
);
await writeFile(
  resolve(directory, "hq-launch-v1.js"),
  '// Keep the app at its normal route without navigating through the old cache.\n' +
    'if (location.pathname === "/hq" || location.pathname === "/hq/" || location.pathname === "/hq-launch") {\n' +
    '  history.replaceState(history.state, "", "/");\n' +
    '}\n'
);
