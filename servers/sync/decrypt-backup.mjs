import { open, unlink } from "node:fs/promises";
import { createDecipheriv, pbkdf2 } from "node:crypto";
import { promisify } from "node:util";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

// Usage: node decrypt-backup.mjs archive.appobackup output.ndjson
// With --password-stdin, read the password from a pipe instead of the terminal.
const [input, output, mode] = process.argv.slice(2);
if (!input || !output || (mode && mode !== "--password-stdin")) {
  console.error("Uso: node decrypt-backup.mjs archivio.appobackup destinazione.ndjson [--password-stdin]");
  process.exit(1);
}
async function passwordFromInput() {
  if (mode === "--password-stdin") {
    let value = "";
    for await (const chunk of process.stdin) value += chunk;
    return value.replace(/[\r\n]+$/, "");
  }
  if (!process.stdin.isTTY) throw Error("Usa --password-stdin per un input non interattivo.");
  const muted = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true });
  process.stderr.write("Password del backup: ");
  const value = await new Promise((resolve) => rl.question("", resolve));
  rl.close(); process.stderr.write("\n");
  return value;
}

let source, destination, created = false;
try {
  const password = await passwordFromInput();
  source = await open(input, "r");
  async function readExactly(length, offset) {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await source.read(buffer, 0, length, offset);
    if (bytesRead !== length) throw Error("Archivio incompleto.");
    return buffer;
  }
  const header = await readExactly(32, 0);
  if (header.subarray(0, 8).toString() !== "APPOBK1\n") throw Error("Formato non riconosciuto.");
  const key = await promisify(pbkdf2)(password, header.subarray(8, 24), 600000, 32, "sha256");
  destination = await open(output, "wx", 0o600); created = true;
  let offset = 32, counter = 0;
  for (;;) {
    if (counter >= 0xffffffff) throw Error("Archivio troppo grande.");
    const size = (await readExactly(4, offset)).readUInt32BE(); offset += 4;
    if (size < 16 || size > 65552) throw Error("Blocco non valido.");
    const data = await readExactly(size, offset); offset += size;
    const position = Buffer.alloc(4); position.writeUInt32BE(counter++);
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.concat([header.subarray(24), position]));
    decipher.setAAD(Buffer.concat([header, position]));
    decipher.setAuthTag(data.subarray(-16));
    const plain = Buffer.concat([decipher.update(data.subarray(0, -16)), decipher.final()]);
    if (!plain.length) {
      if (offset !== (await source.stat()).size) throw Error("Dati aggiuntivi dopo la fine.");
      break;
    }
    await destination.writeFile(plain);
  }
  console.log("Archivio decifrato in " + output);
} catch (error) {
  await destination?.close().catch(() => undefined);
  destination = undefined;
  if (created) await unlink(output).catch(() => undefined);
  console.error("Decifratura non riuscita. Verifica password e integrità del file.");
  process.exitCode = 1;
} finally {
  await source?.close();
  await destination?.close();
}
