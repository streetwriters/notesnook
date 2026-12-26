/*
This file is part of Appojournal, a fork of the Notesnook project
(https://notesnook.com/).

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

/*
Key handling for Appojournal online sync. Nothing secret here leaves the
device except the two "auth keys", which only prove knowledge of the
password or the recovery key.

  password --Argon2id(64 MB)--> master --HKDF--> authKey  (sent, to sign in)
                                          \-HKDF--> encKey  (kept, wraps dataKey)
  recoveryKey (random 256 bit) --HKDF--> recoveryAuthKey (sent)
                                \-HKDF--> recoveryEncKey  (kept, wraps dataKey)
  dataKey (random 256 bit): encrypts every synced item; stored on the server
  only inside the "key bundle", wrapped by encKey and by recoveryEncKey.
*/

import { Cipher, SerializedKey } from "@notesnook/crypto";
import { IStorage } from "../../interfaces.js";

const KEY_SALT = "appojournal";

function subtle() {
  const c = globalThis.crypto;
  if (!c?.subtle) throw new Error("Web Crypto is not available.");
  return c.subtle;
}

export function randomBytes(length: number) {
  return globalThis.crypto.getRandomValues(new Uint8Array(length));
}

/** Standard base64 with padding (what the server expects). */
export function toBase64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

/** URL-safe base64 without padding (what libsodium expects for keys). */
export function toBase64Url(bytes: Uint8Array) {
  return toBase64(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Decodes standard or URL-safe base64, with or without padding. */
export function fromBase64(value: string) {
  let s = value.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hkdf(ikm: Uint8Array, info: string, length = 32) {
  const key = await subtle().importKey(
    "raw",
    ikm as Uint8Array<ArrayBuffer>,
    "HKDF",
    false,
    ["deriveBits"]
  );
  const bits = await subtle().deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new TextEncoder().encode(KEY_SALT),
      info: new TextEncoder().encode(info)
    },
    key,
    length * 8
  );
  return new Uint8Array(bits);
}

export type AccountKeys = { authKey: string; encKey: SerializedKey };

export async function deriveAccountKeys(
  storage: IStorage,
  username: string,
  password: string,
  salt: string
): Promise<AccountKeys> {
  // storage.hash runs Argon2id (64 MB, 3 passes) in the crypto worker.
  const master = fromBase64(
    await storage.hash(password, `appojournal:${username}:${salt}`)
  );
  const authKey = await hkdf(master, "appojournal account auth");
  const encKey = await hkdf(master, "appojournal account enc");
  return {
    authKey: toBase64(authKey),
    encKey: { key: toBase64Url(encKey), salt: KEY_SALT }
  };
}

/** A recovery key is 32 random bytes, shown as 8 groups of 8 hex digits. */
export function generateRecoveryKey() {
  const hex = Array.from(randomBytes(32), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
  return hex.match(/.{8}/g)!.join("-");
}

export function parseRecoveryKey(value: string) {
  const hex = value.toLowerCase().replace(/[^0-9a-f]/g, "");
  if (hex.length !== 64) throw new Error("This recovery key is not valid.");
  return new Uint8Array(hex.match(/.{2}/g)!.map((h) => parseInt(h, 16)));
}

export async function deriveRecoveryKeys(
  recoveryKey: string
): Promise<AccountKeys> {
  const raw = parseRecoveryKey(recoveryKey);
  const authKey = await hkdf(raw, "appojournal recovery auth");
  const encKey = await hkdf(raw, "appojournal recovery enc");
  return {
    authKey: toBase64(authKey),
    encKey: { key: toBase64Url(encKey), salt: KEY_SALT }
  };
}

export function generateDataKey() {
  return toBase64Url(randomBytes(32));
}

export function dataKeyToSerialized(dataKey: string): SerializedKey {
  return { key: dataKey, salt: KEY_SALT };
}

type KeyBundle = {
  v: 1;
  password: Cipher<"base64">;
  recovery?: Cipher<"base64">;
};

export async function createKeyBundle(
  storage: IStorage,
  dataKey: string,
  passwordKey: SerializedKey,
  recoveryKey?: SerializedKey
) {
  const bundle: KeyBundle = {
    v: 1,
    password: await storage.encrypt(passwordKey, dataKey)
  };
  if (recoveryKey)
    bundle.recovery = await storage.encrypt(recoveryKey, dataKey);
  return JSON.stringify(bundle);
}

export async function openKeyBundle(
  storage: IStorage,
  bundle: string,
  key: SerializedKey,
  using: "password" | "recovery"
) {
  const parsed = JSON.parse(bundle) as KeyBundle;
  const cipher = parsed[using];
  if (parsed.v !== 1 || !cipher) throw new Error("Unsupported key bundle.");
  return {
    dataKey: await storage.decrypt(key, cipher),
    recovery: parsed.recovery
  };
}

/** Re-wraps the data key with a new password, keeping the recovery copy. */
export async function rewrapKeyBundle(
  storage: IStorage,
  bundle: string,
  dataKey: string,
  newPasswordKey: SerializedKey
) {
  const parsed = JSON.parse(bundle) as KeyBundle;
  parsed.password = await storage.encrypt(newPasswordKey, dataKey);
  return JSON.stringify(parsed);
}

/**
 * Item ids are hashed with a key derived from the data key, so the server
 * cannot link items to each other (e.g. a note to its content).
 */
export async function createItemIdHasher(dataKey: string, space?: string) {
  const raw = await hkdf(fromBase64(dataKey), "appojournal item id");
  const key = await subtle().importKey(
    "raw",
    raw,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return async (type: string, id: string) =>
    toBase64Url(
      new Uint8Array(
        await subtle().sign(
          "HMAC",
          key,
          // The first journal ("main") keeps the original id scheme.
          new TextEncoder().encode(
            space ? `${space}:${type}:${id}` : `${type}:${id}`
          )
        )
      )
    );
}

/*
Sharing. Every account has an ECDH P-256 key pair made on the device. The
public key is on the server; the private key is stored there only
encrypted with the account's data key. To give someone a journal's key,
the owner's device "seals" it to their public key: a one-time key pair,
ECDH, HKDF and AES-GCM. Only the holder of the private key can open it.
*/

const ECDH = { name: "ECDH", namedCurve: "P-256" } as const;

export type UserKeyPair = { publicKey: string; privateKey: string };

export async function generateUserKeyPair(): Promise<UserKeyPair> {
  const pair = (await subtle().generateKey(ECDH, true, [
    "deriveBits"
  ])) as CryptoKeyPair;
  return {
    publicKey: toBase64(
      new Uint8Array(await subtle().exportKey("raw", pair.publicKey))
    ),
    privateKey: toBase64(
      new Uint8Array(await subtle().exportKey("pkcs8", pair.privateKey))
    )
  };
}

async function sealKey(shared: ArrayBuffer, info: string) {
  const bits = await hkdf(new Uint8Array(shared), info);
  return subtle().importKey(
    "raw",
    bits as Uint8Array<ArrayBuffer>,
    "AES-GCM",
    false,
    ["encrypt", "decrypt"]
  );
}

const SEAL_INFO = "appojournal sealed box";

/** Encrypts `text` so only the owner of `publicKey` can read it. */
export async function sealTo(publicKey: string, text: string) {
  const recipient = await subtle().importKey(
    "raw",
    fromBase64(publicKey) as Uint8Array<ArrayBuffer>,
    ECDH,
    false,
    []
  );
  const eph = (await subtle().generateKey(ECDH, true, [
    "deriveBits"
  ])) as CryptoKeyPair;
  const shared = await subtle().deriveBits(
    { name: "ECDH", public: recipient },
    eph.privateKey,
    256
  );
  const ephPublic = new Uint8Array(
    await subtle().exportKey("raw", eph.publicKey)
  );
  const key = await sealKey(shared, `${SEAL_INFO} ${publicKey}`);
  const iv = randomBytes(12);
  const cipher = await subtle().encrypt(
    {
      name: "AES-GCM",
      iv: iv as Uint8Array<ArrayBuffer>,
      additionalData: ephPublic
    },
    key,
    new TextEncoder().encode(text)
  );
  return JSON.stringify({
    v: 1,
    e: toBase64(ephPublic),
    iv: toBase64(iv),
    c: toBase64(new Uint8Array(cipher))
  });
}

/** Opens a box made by `sealTo` for this key pair. */
export async function openSealed(pair: UserKeyPair, box: string) {
  const parsed = JSON.parse(box) as {
    v: number;
    e: string;
    iv: string;
    c: string;
  };
  if (parsed.v !== 1) throw new Error("Unsupported sealed box.");
  const priv = await subtle().importKey(
    "pkcs8",
    fromBase64(pair.privateKey) as Uint8Array<ArrayBuffer>,
    ECDH,
    false,
    ["deriveBits"]
  );
  const ephPublic = fromBase64(parsed.e);
  const eph = await subtle().importKey(
    "raw",
    ephPublic as Uint8Array<ArrayBuffer>,
    ECDH,
    false,
    []
  );
  const shared = await subtle().deriveBits(
    { name: "ECDH", public: eph },
    priv,
    256
  );
  const key = await sealKey(shared, `${SEAL_INFO} ${pair.publicKey}`);
  const plain = await subtle().decrypt(
    {
      name: "AES-GCM",
      iv: fromBase64(parsed.iv) as Uint8Array<ArrayBuffer>,
      additionalData: ephPublic as Uint8Array<ArrayBuffer>
    },
    key,
    fromBase64(parsed.c) as Uint8Array<ArrayBuffer>
  );
  return new TextDecoder().decode(plain);
}

/**
 * A short code for a public key, for two people to compare (in person or
 * by phone) so they know the server did not swap keys: 5 groups of 4
 * digits.
 */
export async function securityCode(publicKey: string) {
  const digest = new Uint8Array(
    await subtle().digest(
      "SHA-256",
      fromBase64(publicKey) as Uint8Array<ArrayBuffer>
    )
  );
  const groups: string[] = [];
  for (let i = 0; i < 5; i++) {
    const n =
      ((digest[i * 3] << 16) | (digest[i * 3 + 1] << 8) | digest[i * 3 + 2]) %
      10000;
    groups.push(String(n).padStart(4, "0"));
  }
  return groups.join(" ");
}
