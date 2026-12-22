const magic = new TextEncoder().encode("APPOBK1\n");
const maxFrame = 65536;

function join(...arrays) {
  const out = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0));
  let offset = 0;
  for (const a of arrays) { out.set(a, offset); offset += a.length; }
  return out;
}

function u32(n) {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n);
  return out;
}

/** Encrypt locally. Each frame authenticates the header and its position. */
export async function encryptBackup(stream, password) {
  if (password.length < 12) throw new Error("Usa almeno 12 caratteri per la password del backup.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prefix = crypto.getRandomValues(new Uint8Array(8));
  const header = join(magic, salt, prefix);
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt"]
  );
  const parts = [header];
  let counter = 0, tail = "";
  const decoder = new TextDecoder();
  async function frame(bytes) {
    if (counter >= 0xffffffff) throw new Error("Backup troppo grande.");
    const position = u32(counter++);
    const encrypted = new Uint8Array(await crypto.subtle.encrypt({
      name: "AES-GCM", iv: join(prefix, position), additionalData: join(header, position)
    }, key, bytes));
    parts.push(u32(encrypted.length), encrypted);
  }
  const reader = stream.getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      tail = (tail + decoder.decode(value, { stream: true })).slice(-32);
      for (let i = 0; i < value.length; i += maxFrame)
        await frame(value.subarray(i, i + maxFrame));
    }
    tail += decoder.decode();
    if (!tail.endsWith('{"end":true}\n')) throw new Error("Download incompleto. Riprova.");
    await frame(new Uint8Array()); // authenticated end marker
    return new Blob(parts, { type: "application/octet-stream" });
  } finally { reader.releaseLock(); }
}
