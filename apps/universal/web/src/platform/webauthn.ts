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

import type { Webauthn } from "../../../app/src/platform";

// The browser asks for the security key's PIN itself, so `pin` is unused.
// Registration requires the PRF extension, like the web app always has.

export const webauthn: Webauthn = {
  isAvailable: async () =>
    typeof window.PublicKeyCredential !== "undefined" &&
    !!navigator.credentials,
  async register({ userId, userName, displayName }) {
    const { getFormattedDate } = await import("@notesnook/common");
    const challenge = window.crypto.getRandomValues(new Uint32Array(1));
    const firstSalt = window.crypto.getRandomValues(new Uint8Array(32));
    const result = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: "Notesnook" },
        user: {
          id: userId as BufferSource,
          name: `${userName} (${getFormattedDate(new Date(), "date-time")})`,
          displayName: displayName || userName
        },
        pubKeyCredParams: [
          { alg: -7, type: "public-key" }, // ES256
          { alg: -257, type: "public-key" } // RS256
        ],
        authenticatorSelection: {
          userVerification: "required",
          residentKey: "required",
          requireResidentKey: true,
          authenticatorAttachment: "cross-platform"
        },
        extensions: { prf: { eval: { first: firstSalt } } },
        hints: ["security-key"]
      }
    });

    if (
      !result ||
      !(result instanceof PublicKeyCredential) ||
      !result.getClientExtensionResults().prf?.enabled
    )
      throw new Error(
        "Could not register security key: your browser or security key does not support the PRF WebAuthn extension."
      );

    return {
      credentialId: new Uint8Array(result.rawId),
      transports: (
        result.response as AuthenticatorAttestationResponse
      ).getTransports(),
      prfEnabled: true
    };
  },
  async getPrf({ credentialId, salt, transports }) {
    const challenge = window.crypto.getRandomValues(new Uint32Array(1));
    const result = await navigator.credentials.get({
      publicKey: {
        challenge,
        userVerification: "required",
        allowCredentials: [
          {
            id: credentialId as BufferSource,
            type: "public-key",
            transports: transports as AuthenticatorTransport[] | undefined
          }
        ],
        extensions: { prf: { eval: { first: salt as BufferSource } } },
        hints: ["security-key"]
      }
    });

    if (!result || !(result instanceof PublicKeyCredential))
      throw new Error("Invalid response.");

    const first = result.getClientExtensionResults().prf?.results?.first;
    if (!first)
      throw new Error(
        "Could not create encryption key: the WebAuthn PRF response did not include salt bytes."
      );
    return ArrayBuffer.isView(first)
      ? new Uint8Array(first.buffer, first.byteOffset, first.byteLength)
      : new Uint8Array(first);
  },
  onStatus: () => () => {}
};
