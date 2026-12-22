import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const versionFile = new URL("../apps/web/src/common/appo-version.ts", import.meta.url);
const namesFile = new URL("../apps/web/src/common/appo-codenames.ts", import.meta.url);
const source = await readFile(versionFile, "utf8");
const names = await readFile(namesFile, "utf8");
const current = source.match(/export const APPO_VERSION = "(\d+)\.(\d{2})";/);
const first = names.match(/APPO_CODENAME_FIRST_VERSION = "(\d+)\.(\d{2})"/);
const list = names.match(/APPO_CODENAMES: readonly string\[\] = \[([\s\S]*?)\];/);
if (!current || !first || !list) throw Error("Versione o nomi in codice non riconosciuti.");
const number = Number(current[1]) * 100 + Number(current[2]) + 1;
const firstNumber = Number(first[1]) * 100 + Number(first[2]);
const words = [...list[1].matchAll(/"(?:[^"\\]|\\.)*"/g)];
const name = words[number - firstNumber];
if (!name) throw Error("Aggiungi altri nomi in codice prima della pubblicazione.");
const next = Math.floor(number / 100) + "." + String(number % 100).padStart(2, "0");
await writeFile(versionFile, source.replace(current[0], 'export const APPO_VERSION = "' + next + '";'));
console.log("Appojournal " + next + " · " + JSON.parse(name[0]) + " (" + fileURLToPath(versionFile) + ")");
