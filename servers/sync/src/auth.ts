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
How sign-in works (see servers/sync/README.md for the full picture):

The client derives two keys from the password with Argon2id and a per-user
random salt: an auth key and an encryption key. Only the auth key is ever
sent here. The server stores SHA-256(server_salt || auth_key), so a leaked
database does not let anyone sign in, and the encryption key never leaves
the device, so the server cannot decrypt anything.
*/

import { D1Database, Env, User } from "./types";
import {
  HttpError,
  hmac,
  json,
  normalizeUsername,
  now,
  randomBase64,
  readJson,
  requireBase64,
  requireString,
  safeEqual,
  sha256
} from "./util";

export const KDF = { alg: "argon2id", opslimit: 3, memlimit: 64 * 1024 * 1024 };
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
const MAX_KEY_BUNDLE = 8 * 1024;

const LIMITS = {
  // failed logins per username
  loginUser: { max: 10, window: 15 * 60 * 1000 },
  // failed logins per IP
  loginIp: { max: 30, window: 15 * 60 * 1000 },
  // new accounts per IP
  register: { max: 5, window: 60 * 60 * 1000 }
};

async function ipKey(request: Request, secret: string) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  // Only a keyed hash of the IP is stored, and only for the rate limit window.
  return hmac(secret, "ip:" + ip);
}

async function checkLimit(
  db: D1Database,
  key: string,
  limit: { max: number; window: number }
) {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM attempts WHERE key = ? AND at > ?`)
    .bind(key, now() - limit.window)
    .first<{ n: number }>();
  if (row && row.n >= limit.max)
    throw new HttpError(429, "too_many_attempts", "Too many attempts, try later");
}

async function recordAttempt(db: D1Database, ...keys: string[]) {
  const t = now();
  await db.batch([
    // Old entries are pruned as we go, so the table stays small.
    db.prepare(`DELETE FROM attempts WHERE at < ?`).bind(t - 60 * 60 * 1000),
    ...keys.map((k) =>
      db.prepare(`INSERT INTO attempts (key, at) VALUES (?, ?)`).bind(k, t)
    )
  ]);
}

async function verifier(serverSalt: string, authKey: string) {
  return sha256(serverSalt, ":", authKey);
}

async function createSession(db: D1Database, userId: number) {
  const token = randomBase64(32);
  const t = now();
  await db.batch([
    db.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(t),
    db
      .prepare(
        `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)`
      )
      .bind(await sha256(token), userId, t + SESSION_TTL)
  ]);
  return token;
}

/** Returns the signed-in user for a request, or throws 401. */
export async function authenticate(db: D1Database, request: Request) {
  const header = request.headers.get("Authorization") || "";
  const match = /^Bearer ([A-Za-z0-9+/=]{20,100})$/.exec(header);
  if (!match) throw new HttpError(401, "unauthorized");
  const row = await db
    .prepare(
      `SELECT u.*, s.token_hash AS token_hash FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    )
    .bind(await sha256(match[1]), now())
    .first<User & { token_hash: string }>();
  if (!row) throw new HttpError(401, "unauthorized");
  return row;
}

/** Checks the auth key of an already signed-in user (for risky actions). */
async function confirmAuthKey(user: User, value: unknown) {
  const authKey = requireBase64(value, "authKey", 32, 64);
  if (!safeEqual(await verifier(user.server_salt, authKey), user.verifier))
    throw new HttpError(403, "wrong_password");
}

// GET /api/auth/params?username=
// Unknown usernames get a stable fake salt, so this endpoint does not reveal
// which usernames exist.
export async function params(db: D1Database, secret: string, url: URL) {
  const username = normalizeUsername(url.searchParams.get("username"));
  const user = await db
    .prepare(`SELECT salt FROM users WHERE username = ?`)
    .bind(username)
    .first<{ salt: string }>();
  const salt = user
    ? user.salt
    : (await hmac(secret, "salt:" + username)).slice(0, 24);
  return json({ salt, kdf: KDF });
}

// POST /api/auth/register
export async function register(
  db: D1Database,
  secret: string,
  env: Env,
  request: Request
) {
  if (env.REGISTRATION_OPEN === "false")
    throw new HttpError(403, "registration_closed");
  const body = await readJson(request, 16 * 1024);
  const username = normalizeUsername(body.username);
  const salt = requireBase64(body.salt, "salt", 16, 32);
  const authKey = requireBase64(body.authKey, "authKey", 32, 64);
  const keyBundle = requireString(body.keyBundle, "keyBundle", MAX_KEY_BUNDLE);

  const ip = await ipKey(request, secret);
  await checkLimit(db, "reg:" + ip, LIMITS.register);

  const serverSalt = randomBase64(16);
  const result = await db
    .prepare(
      `INSERT OR IGNORE INTO users
       (username, salt, verifier, server_salt, key_bundle, created_at)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING id`
    )
    .bind(
      username,
      salt,
      await verifier(serverSalt, authKey),
      serverSalt,
      keyBundle,
      now()
    )
    .first<{ id: number }>();
  if (!result) throw new HttpError(409, "username_taken");
  await recordAttempt(db, "reg:" + ip);

  return json({ token: await createSession(db, result.id) }, 201);
}

// POST /api/auth/login
export async function login(db: D1Database, secret: string, request: Request) {
  const body = await readJson(request, 4 * 1024);
  const username = normalizeUsername(body.username);
  const authKey = requireBase64(body.authKey, "authKey", 32, 64);

  const ip = await ipKey(request, secret);
  const userKey = "login:" + (await hmac(secret, "user:" + username));
  await checkLimit(db, userKey, LIMITS.loginUser);
  await checkLimit(db, "login:" + ip, LIMITS.loginIp);

  const user = await db
    .prepare(`SELECT * FROM users WHERE username = ?`)
    .bind(username)
    .first<User>();
  // Hash even when the user does not exist, so timing looks the same.
  const expected = await verifier(user?.server_salt || "none", authKey);
  if (!user || !safeEqual(expected, user.verifier)) {
    await recordAttempt(db, userKey, "login:" + ip);
    throw new HttpError(401, "wrong_credentials", "Wrong username or password");
  }

  return json({
    token: await createSession(db, user.id),
    keyBundle: user.key_bundle
  });
}

// POST /api/auth/logout
export async function logout(db: D1Database, request: Request) {
  const user = await authenticate(db, request);
  await db
    .prepare(`DELETE FROM sessions WHERE token_hash = ?`)
    .bind(user.token_hash)
    .run();
  return json({ ok: true });
}

// GET /api/account
export async function account(db: D1Database, env: Env, request: Request) {
  const user = await authenticate(db, request);
  return json({
    username: user.username,
    createdAt: user.created_at,
    keyBundle: user.key_bundle,
    usage: { bytes: user.bytes, quota: quota(env) }
  });
}

// PUT /api/account/password
// The client re-wraps its data key with the new password and sends the new
// bundle; notes themselves do not need re-encrypting. Other sessions end.
export async function changePassword(db: D1Database, request: Request) {
  const user = await authenticate(db, request);
  const body = await readJson(request, 16 * 1024);
  await confirmAuthKey(user, body.authKey);
  const salt = requireBase64(body.newSalt, "newSalt", 16, 32);
  const authKey = requireBase64(body.newAuthKey, "newAuthKey", 32, 64);
  const keyBundle = requireString(
    body.newKeyBundle,
    "newKeyBundle",
    MAX_KEY_BUNDLE
  );
  const serverSalt = randomBase64(16);
  await db.batch([
    db
      .prepare(
        `UPDATE users SET salt = ?, verifier = ?, server_salt = ?, key_bundle = ?
         WHERE id = ?`
      )
      .bind(salt, await verifier(serverSalt, authKey), serverSalt, keyBundle, user.id),
    db
      .prepare(`DELETE FROM sessions WHERE user_id = ? AND token_hash != ?`)
      .bind(user.id, user.token_hash)
  ]);
  return json({ ok: true });
}

// DELETE /api/account
export async function deleteAccount(
  db: D1Database,
  env: Env,
  request: Request
) {
  const user = await authenticate(db, request);
  const body = await readJson(request, 4 * 1024);
  await confirmAuthKey(user, body.authKey);

  if (env.FILES) {
    const files = await db
      .prepare(`SELECT id FROM files WHERE user_id = ?`)
      .bind(user.id)
      .all<{ id: string }>();
    const keys = files.results.map((f) => `${user.id}/${f.id}`);
    for (let i = 0; i < keys.length; i += 1000)
      await env.FILES.delete(keys.slice(i, i + 1000));
  }
  await db.batch([
    db.prepare(`DELETE FROM items WHERE user_id = ?`).bind(user.id),
    db.prepare(`DELETE FROM files WHERE user_id = ?`).bind(user.id),
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(user.id),
    db.prepare(`DELETE FROM users WHERE id = ?`).bind(user.id)
  ]);
  return json({ ok: true });
}

export function quota(env: Env) {
  const value = Number(env.QUOTA_BYTES);
  return Number.isFinite(value) && value > 0 ? value : 250 * 1024 * 1024;
}
