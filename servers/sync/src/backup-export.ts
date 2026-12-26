const enc = new TextEncoder();
const FRAME = 65536;
const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export async function sha256Hex(data: Uint8Array) {
  return hex(await crypto.subtle.digest("SHA-256", data as BufferSource));
}
export async function hmacHex(keyText: string, message: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(keyText),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}
async function* chunks(source: ReadableStream<Uint8Array>) {
  const r = source.getReader();
  try {
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      if (value && value.length) yield value;
    }
  } finally {
    r.releaseLock();
  }
}
export function withIntegrityTrailer(
  source: ReadableStream<Uint8Array>,
  opts: { backupId: string; signingKey?: string }
) {
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const parts: Uint8Array[] = [];
      let total = 0;
      for await (const c of chunks(source)) {
        parts.push(c);
        total += c.length;
      }
      const all = new Uint8Array(total);
      let off = 0;
      for (const p of parts) {
        all.set(p, off);
        off += p.length;
      }
      const endLine = enc.encode('{"end":true}\\n');
      const hasEnd =
        total >= endLine.length &&
        endLine.every((b, i) => all[total - endLine.length + i] === b);
      const body = hasEnd ? all.subarray(0, total - endLine.length) : all;
      const digest = await sha256Hex(body);
      const signed =
        "appoknox-backup-v1:" +
        opts.backupId +
        ":" +
        body.length +
        ":" +
        digest;
      const signature = opts.signingKey
        ? await hmacHex(opts.signingKey, signed)
        : null;
      controller.enqueue(body);
      controller.enqueue(
        enc.encode(
          JSON.stringify({
            type: "integrity",
            alg: "SHA-256",
            backupId: opts.backupId,
            bytes: body.length,
            sha256: digest,
            signatureAlg: signature ? "HMAC-SHA-256" : null,
            signature
          }) + "\\n"
        )
      );
      if (hasEnd) controller.enqueue(endLine);
      controller.close();
    }
  });
}
export async function encryptBackupStream(
  source: ReadableStream<Uint8Array>,
  password: string
) {
  if (password.length < 12) throw new Error("backup password too short");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const base = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations: 600000,
      hash: "SHA-256"
    },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );
  const header = new Uint8Array(28);
  header.set(enc.encode("APPOBK1\n"));
  header.set(salt, 8);
  new DataView(header.buffer).setUint32(24, 600000);
  let position = 0;
  const frame = async (plain: Uint8Array) => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const aad = new Uint8Array(header.length + 8);
    aad.set(header);
    new DataView(aad.buffer).setBigUint64(header.length, BigInt(position++));
    const cipher = new Uint8Array(
      await crypto.subtle.encrypt(
        {
          name: "AES-GCM",
          iv: iv as BufferSource,
          additionalData: aad as BufferSource
        },
        key,
        plain as BufferSource
      )
    );
    const out = new Uint8Array(16 + cipher.length);
    new DataView(out.buffer).setUint32(0, 12 + cipher.length);
    out.set(iv, 4);
    out.set(cipher, 16);
    return out;
  };
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(header);
        let buf = new Uint8Array(0);
        for await (const c of chunks(source)) {
          const m = new Uint8Array(buf.length + c.length);
          m.set(buf);
          m.set(c, buf.length);
          buf = m;
          while (buf.length >= FRAME) {
            controller.enqueue(await frame(buf.subarray(0, FRAME)));
            buf = buf.slice(FRAME);
          }
        }
        if (buf.length) controller.enqueue(await frame(buf));
        controller.enqueue(await frame(new Uint8Array(0)));
        controller.close();
      } catch (e) {
        controller.error(e);
      }
    }
  });
}
export async function decryptBackupExport(data:Uint8Array,password:string){
 if(data.length<28||new TextDecoder().decode(data.subarray(0,8))!=="APPOBK1\n")throw new Error("invalid_backup_export");
 const header=data.subarray(0,28);const salt=header.subarray(8,24);const base=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt:salt as BufferSource,iterations:600000,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["decrypt"]);let off=28,pos=0;const parts:Uint8Array[]=[];
 while(off<data.length){if(off+16>data.length)throw new Error("truncated_backup_export");const len=new DataView(data.buffer,data.byteOffset+off,4).getUint32(0);if(len<28||off+4+len>data.length)throw new Error("invalid_backup_frame");const iv=data.subarray(off+4,off+16);const cipher=data.subarray(off+16,off+4+len);const aad=new Uint8Array(header.length+8);aad.set(header);new DataView(aad.buffer).setBigUint64(header.length,BigInt(pos++));const plain=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:iv as BufferSource,additionalData:aad as BufferSource},key,cipher as BufferSource));parts.push(plain);off+=4+len;}
 const total=parts.reduce((n,p)=>n+p.length,0);const out=new Uint8Array(total);let o=0;for(const p of parts){out.set(p,o);o+=p.length;}return out;}
export async function verifyBackupPlaintext(data:Uint8Array){const text=new TextDecoder().decode(data);const lines=text.trimEnd().split("\n");const trailer=JSON.parse(lines[lines.length-1]);if(trailer.type!=="integrity"||trailer.alg!=="SHA-256")throw new Error("missing_integrity_trailer");const body=new TextEncoder().encode(lines.slice(0,-1).join("\n")+"\n");const digest=await crypto.subtle.digest("SHA-256",body as BufferSource);const hex=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");if(hex!==trailer.sha256||body.length!==trailer.bytes)throw new Error("integrity_mismatch");return{lines:lines.length-1,bytes:body.length,sha256:hex};}
