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

import { getFormattedDate } from "@notesnook/common";
import { environment, webauthn } from "@platform";
import { randomBytes, subtle } from "../interfaces/subtle";

export type SecurityKeyConfig = {
  firstSalt: Uint8Array;
  label: string;
  rawId: ArrayBuffer;
  transports: string[];
};

// The PIN is what the security key's owner typed. The browser asks for it
// itself, so the web's `webauthn` service ignores it.
async function registerSecurityKey(
  userId: Uint8Array,
  username: string,
  pin = ""
) {
  const firstSalt = randomBytes(32);
  const made = await webauthn.register({
    userId,
    userName: `${username} (${getFormattedDate(new Date(), "date-time")})`,
    displayName: username,
    pin
  });
  if (!made.prfEnabled)
    throw new Error(
      `Could not register security key: your ${
        environment.platform === "web" ? "browser or " : ""
      }security key does not support the PRF WebAuthn extension.`
    );

  return {
    firstSalt,
    transports: made.transports,
    rawId: made.credentialId.buffer.slice(
      made.credentialId.byteOffset,
      made.credentialId.byteOffset + made.credentialId.byteLength
    ) as ArrayBuffer
  };
}

async function getEncryptionKey(
  config: {
    rawId: ArrayBuffer;
    firstSalt: Uint8Array;
    label: string;
    transports: string[];
  },
  pin = ""
) {
  const { firstSalt, label, rawId, transports } = config;
  const secret = await webauthn.getPrf({
    credentialId: new Uint8Array(rawId),
    salt: firstSalt,
    pin,
    transports
  });

  const keyDerivationKey = await subtle.importKey(
    "raw",
    secret as never,
    "HKDF",
    false,
    ["deriveKey"]
  );

  // Never forget what you set this value to or the key can't be derived later
  const info = new TextEncoder().encode(label);
  // `salt` is a required argument for `deriveKey()`, but should be empty
  const salt = new Uint8Array();
  const encryptionKey = await subtle.deriveKey(
    { name: "HKDF", info, salt, hash: "SHA-256" },
    keyDerivationKey,
    { name: "AES-KW", length: 256 },
    false,
    ["wrapKey", "unwrapKey"]
  );

  // A key of the target's own crypto service: each target's key store types
  // it its own way (the browser's CryptoKey, the platform's), so it is left open.
  return { encryptionKey: encryptionKey as never };
}

export const WebAuthn = { registerSecurityKey, getEncryptionKey };
