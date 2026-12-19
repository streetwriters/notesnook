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
