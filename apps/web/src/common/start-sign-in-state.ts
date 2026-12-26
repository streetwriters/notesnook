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
Sign-in chosen on the start screen, before the journal exists on this
device. The online password also becomes the passphrase that locks this
device, so there is one password to remember. It is kept in memory only
until the app has opened and signed in (see start-sign-in.ts).
*/

import type { AppoSyncState } from "@notesnook/core";

export type StartSignIn =
  | { kind: "authenticated"; session: AppoSyncState }
  | { kind: "login"; email: string; password: string }
  /** The admin's first access: the account is made with a new password. */
  | { kind: "first"; email: string; password: string; setupToken: string };

let pending: StartSignIn | undefined;
let localAccessRequested = false;

export function requestLocalAccess() {
  localAccessRequested = true;
}
export function isLocalAccessRequested() {
  return localAccessRequested;
}
export function authenticatedUsername() {
  return pending?.kind === "authenticated"
    ? pending.session.username
    : undefined;
}

/** Hands the job over (once). */
export function takeStartSignIn() {
  const job = pending;
  pending = undefined;
  return job;
}

export function setStartSignIn(value: StartSignIn) {
  localAccessRequested = false;
  pending = value;
}

export function hasStartSignIn() {
  return !!pending;
}

/**
 * Asks the server whether this is the admin's first access with the
 * temporary password. Returns the setup token, or undefined.
 */
export async function checkFirstAccess(email: string, password: string) {
  try {
    const res = await fetch("/api/auth/first-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password })
    });
    if (!res.ok) return;
    const data = (await res.json()) as { setupToken?: string };
    return data.setupToken;
  } catch {
    return;
  }
}
