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

// Minimal shapes of the Cloudflare bindings we use, so the server has no
// build-time dependency on @cloudflare/workers-types.

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  meta: { changes: number };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

export interface R2ObjectBody {
  body: ReadableStream;
  size: number;
}

export interface R2Bucket {
  put(
    key: string,
    value: ReadableStream | ArrayBuffer | Uint8Array | string
  ): Promise<unknown>;
  get(key: string): Promise<R2ObjectBody | null>;
  delete(keys: string | string[]): Promise<void>;
}

export interface Env {
  DB?: D1Database;
  FILES?: R2Bucket;
  /** Max stored bytes per account (notes + files). Default 250 MB. */
  QUOTA_BYTES?: string;
  /** Set to "false" to stop new sign-ups. */
  REGISTRATION_OPEN?: string;
  /** New accounts per IP per hour (default 5). */
  REGISTER_PER_HOUR?: string;
  /** E-mail address(es) that get an alert on every sign-in/unlock. */
  ALERT_EMAIL_TO?: string;
  /** Resend API key (secret). Alerts are off without it. */
  RESEND_API_KEY?: string;
  /** Sender. Default "Appojournal <onboarding@resend.dev>". */
  ALERT_EMAIL_FROM?: string;
  /**
   * Sender of verification codes, on a domain verified in Resend, e.g.
   * "Appojournal <noreply@digireale.com>". With RESEND_API_KEY it turns on
   * e-mail verification for new accounts.
   */
  MAIL_FROM?: string;
  /** The admin account's e-mail (comma-separated for several). */
  ADMIN_EMAIL?: string;
  /** Assign administration to the first successfully registered account. */
  FIRST_USER_ADMIN?: string;
  /** Public HTTPS origin used in email links. */
  PUBLIC_ORIGIN?: string;
  ACTIVATION_FROM?: string;
  ACTIVATION_TO?: string;
  /**
   * Temporary password (secret) for the admin's first access. It only
   * starts the creation of the admin account, which then needs a new
   * password, and stops working once the account exists.
   */
  ADMIN_TEMP_PASSWORD?: string;
  HQ_SETUP_HASH?: string;
  /** Time zone used in the alert. Default Europe/Rome. */
  ALERT_TIMEZONE?: string;
  /** Override of the Resend endpoint, for tests. */
  RESEND_API_URL?: string;
}

export interface User {
  access_state: "active" | "pending" | "suspended";
  id: number;
  username: string;
  salt: string;
  verifier: string;
  server_salt: string;
  key_bundle: string;
  recovery_verifier: string | null;
  recovery_server_salt: string | null;
  seq: number;
  bytes: number;
  created_at: number;
  /** For sharing: the user's public key, and private key wrapped on the device. */
  public_key: string | null;
  private_key_box: string | null;
}
