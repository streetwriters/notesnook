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

import { WaitUntil, queueAlert } from "./alerts";
import { checkCode, verificationEnabled } from "./verify";
import { checkSetupToken, isAdmin } from "./admin";
import { betterSession, betterSignIn, endBetterSession } from "./better-auth";
import { D1Database, Env, User } from "./types";
import {
  HttpError,
  hmac,
  json,
  normalizeEmail,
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

export async function ipKey(request: Request, secret: string) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  // Only a keyed hash of the IP is stored, and only for the rate limit window.
  return hmac(secret, "ip:" + ip);
}

export async function checkLimit(
  db: D1Database,
  key: string,
  limit: { max: number; window: number }
) {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM attempts WHERE key = ? AND at > ?`)
    .bind(key, now() - limit.window)
    .first<{ n: number }>();
  if (row && row.n >= limit.max)
    throw new HttpError(
      429,
      "too_many_attempts",
      "Too many attempts, try later"
    );
}

export async function recordAttempt(db: D1Database, ...keys: string[]) {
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

async function createSession(db: D1Database, userId: number, ttl = SESSION_TTL) {
  const token = randomBase64(32);
  const t = now();
  await db.batch([
    db.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(t),
    db
      .prepare(
        `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)`
      )
      .bind(await sha256(token), userId, t + ttl)
  ]);
  return token;
}

/** Returns the signed-in user for a request, or throws 401. */
export async function authenticate(db: D1Database, request: Request) {
  const header = request.headers.get("Authorization") || "";
  if (/^Bearer [^\s]*\.[^\s]+$/.test(header)) {
    const user = await betterSession(db, request);
    if (!user) throw new HttpError(401, "unauthorized");
    return user;
  }
  const match = /^Bearer ([A-Za-z0-9+/=]{20,100})$/.exec(header);
  if (!match) throw new HttpError(401, "unauthorized");
  const row = await db
    .prepare(
      `SELECT u.*, s.token_hash AS token_hash FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE u.access_state = 'active' AND s.token_hash = ? AND s.expires_at > ?`
    )
    .bind(await sha256(match[1]), now())
    .first<User & { token_hash: string }>();
  if (!row) throw new HttpError(401, "unauthorized");
  return row;
}

/**
 * Checks the password (auth key) or the recovery key (recovery auth key) of
 * an already signed-in user, for risky actions.
 */
export async function confirmAuthKey(
  user: User,
  body: { authKey?: unknown; recoveryAuthKey?: unknown }
) {
  if (body.recoveryAuthKey !== undefined) {
    const key = requireBase64(body.recoveryAuthKey, "recoveryAuthKey", 32, 64);
    if (
      !user.recovery_verifier ||
      !user.recovery_server_salt ||
      !safeEqual(
        await verifier(user.recovery_server_salt, key),
        user.recovery_verifier
      )
    )
      throw new HttpError(403, "wrong_recovery_key");
    return;
  }
  const authKey = requireBase64(body.authKey, "authKey", 32, 64);
  if (!safeEqual(await verifier(user.server_salt, authKey), user.verifier))
    throw new HttpError(403, "wrong_password");
}

async function recoveryColumns(value: unknown) {
  if (value === undefined || value === null) return [null, null];
  const key = requireBase64(value, "recoveryAuthKey", 32, 64);
  const salt = randomBase64(16);
  return [await verifier(salt, key), salt];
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
  request: Request,
  waitUntil?: WaitUntil,
  verifiedEnrollment = false
) {
  const body = await readJson(request, 16 * 1024);
  // New accounts are an e-mail address.
  const username = normalizeEmail(body.username);
  if (env.FIRST_USER_ADMIN === "true" && !env.ADMIN_EMAIL && env.ACTIVATION_TO &&
      !env.ACTIVATION_FROM && (username !== env.ACTIVATION_TO || !verificationEnabled(env)))
    throw new HttpError(403,"registration_closed");
  if (env.ACTIVATION_FROM && (username === env.ACTIVATION_TO || username === env.ACTIVATION_FROM)) throw new HttpError(409,"username_taken");
  const invited = !!(await db.prepare("SELECT email FROM hq_invites WHERE email = ?")
    .bind(username).first());
  const firstUserMode = env.FIRST_USER_ADMIN === "true";
  const bootstrap = firstUserMode && !env.ADMIN_EMAIL;
  if (env.REGISTRATION_OPEN === "false" && !invited && !bootstrap)
    throw new HttpError(403, "registration_closed");
  if (body.inviteOnly === true && (!invited || !verificationEnabled(env)))
    throw new HttpError(403, "invite_required");
  const salt = requireBase64(body.salt, "salt", 16, 32);
  const authKey = requireBase64(body.authKey, "authKey", 32, 64);
  const keyBundle = requireString(body.keyBundle, "keyBundle", MAX_KEY_BUNDLE);

  const ip = await ipKey(request, secret);
  await checkLimit(db, "reg:" + ip, {
    ...LIMITS.register,
    max: Number(env.REGISTER_PER_HOUR) || LIMITS.register.max
  });

  const [recoveryVerifier, recoverySalt] = await recoveryColumns(
    body.recoveryAuthKey
  );
  const exists = await db
    .prepare(`SELECT id FROM users WHERE username = ?`)
    .bind(username)
    .first();
  if (exists) throw new HttpError(409, "username_taken");
  // The address must be the person's own (when the site verifies e-mails).
  // The admin's first access uses a token from the temporary password.
  if (!firstUserMode && isAdmin(env, username) && body.setupToken === undefined)
    throw new HttpError(403, "admin_setup_required");
  if (firstUserMode && body.setupToken !== undefined)
    throw new HttpError(403, "legacy_setup_disabled");
  if (body.setupToken !== undefined)
    await checkSetupToken(secret, env, username, body.setupToken);
  else if (!verifiedEnrollment) await checkCode(db, secret, env, username, body.emailCode);

  const serverSalt = randomBase64(16);
  const [inserted] = await db.batch([
    db.prepare(
      `INSERT OR IGNORE INTO users
       (username, salt, verifier, server_salt, key_bundle,
        recovery_verifier, recovery_server_salt, created_at, access_state)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, CASE
         WHEN ? = 1 OR (? = 1 AND NOT EXISTS (SELECT 1 FROM users)
           AND NOT EXISTS (SELECT 1 FROM meta WHERE key = 'first_admin_email'))
           OR (? = 1 AND EXISTS (SELECT 1 FROM hq_invites WHERE email = ?))
         THEN 'active' ELSE 'pending' END
       WHERE ? = 0 OR EXISTS (SELECT 1 FROM hq_invites WHERE email = ?)
       RETURNING id, access_state`
    )
    .bind(
      username,
      salt,
      await verifier(serverSalt, authKey),
      serverSalt,
      keyBundle,
      recoveryVerifier,
      recoverySalt,
      now(),
      !firstUserMode && isAdmin(env, username) ? 1 : 0,
      firstUserMode ? 1 : 0,
      verificationEnabled(env) ? 1 : 0,
      username,
      body.inviteOnly === true ? 1 : 0,
      username
    ),
    db.prepare(`INSERT OR IGNORE INTO meta (key, value)
      SELECT 'first_admin_email', username FROM users WHERE ? = 1
      ORDER BY id LIMIT 1`).bind(firstUserMode ? 1 : 0),
    db.prepare(`DELETE FROM hq_invites WHERE email = ? AND EXISTS
      (SELECT 1 FROM users WHERE username = ?)`).bind(username, username)
  ]);
  const result = inserted.results[0] as { id: number; access_state: string } | undefined;
  if (!result) throw new HttpError(409, "registration_unavailable");
  await recordAttempt(db, "reg:" + ip);
  await queueAlert(env, request, waitUntil, "register", username);

  if (result.access_state !== "active") return json({ pending: true }, 202);
  return json({ token: await createSession(db, result.id) }, 201);
}

// POST /api/auth/login     { username, authKey }
// POST /api/auth/recover   { username, recoveryAuthKey }
// Both return a session and the key bundle. After a recovery sign-in the
// device sets a new password with PUT /api/account/password.
export async function login(
  db: D1Database,
  secret: string,
  env: Env,
  request: Request,
  mode: "password" | "recovery" = "password",
  waitUntil?: WaitUntil
) {
  const body = await readJson(request, 4 * 1024);
  const username = normalizeUsername(body.username);
  const key =
    mode === "password"
      ? requireBase64(body.authKey, "authKey", 32, 64)
      : requireBase64(body.recoveryAuthKey, "recoveryAuthKey", 32, 64);

  const ip = await ipKey(request, secret);
  const userKey = "login:" + (await hmac(secret, "user:" + username));
  await checkLimit(db, userKey, LIMITS.loginUser);
  await checkLimit(db, "login:" + ip, LIMITS.loginIp);

  const user = await db
    .prepare(`SELECT * FROM users WHERE username = ?`)
    .bind(username)
    .first<User>();
  const [salt, stored] =
    mode === "password"
      ? [user?.server_salt, user?.verifier]
      : [user?.recovery_server_salt, user?.recovery_verifier];
  // Hash even when the user does not exist, so timing looks the same.
  const expected = await verifier(salt || "none", key);
  if (!user || !stored || !safeEqual(expected, stored)) {
    await recordAttempt(db, userKey, "login:" + ip);
    throw new HttpError(
      401,
      "wrong_credentials",
      mode === "password"
        ? "Wrong username or password"
        : "Wrong username or recovery key"
    );
  }

  if (user.access_state !== "active")
    throw new HttpError(403, "account_inactive", user.access_state === "pending"
      ? "Account in attesa di approvazione."
      : "Account sospeso. Contatta l’amministratore.");
  const panel = request.headers.get("X-HQ-Panel") === "1";
  if (panel && !isAdmin(env, user.username)) throw new HttpError(403, "not_admin");
  const token = mode === "password"
    ? await betterSignIn(db, request, username, key)
    : await createSession(db, user.id, panel ? 900000 : SESSION_TTL);
  await queueAlert(
    env,
    request,
    waitUntil,
    mode === "password" ? "login" : "recovery",
    user.username
  );
  return json({ token, keyBundle: user.key_bundle });
}

// POST /api/auth/logout
export async function logout(db: D1Database, request: Request) {
  const user = await authenticate(db, request);
  if (user.token_hash.startsWith("ba:"))
    await endBetterSession(db, user.token_hash.slice(3));
  else await db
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
    hasRecoveryKey: !!user.recovery_verifier,
    usage: { bytes: user.bytes, quota: quota(env) },
    isAdmin: isAdmin(env, user.username),
    publicKey: user.public_key || undefined,
    privateKeyBox: user.private_key_box || undefined
  });
}

const MAX_PUBLIC_KEY = 512;
const MAX_PRIVATE_KEY_BOX = 4 * 1024;

// PUT /api/account/keys { publicKey, privateKeyBox }
// The user's key pair for sharing journals. The private key arrives
// encrypted with the user's data key. It is set once.
export async function setKeys(db: D1Database, request: Request) {
  const user = await authenticate(db, request);
  const body = await readJson(request, 16 * 1024);
  const publicKey = requireBase64(
    body.publicKey,
    "publicKey",
    32,
    MAX_PUBLIC_KEY
  );
  const privateKeyBox = requireString(
    body.privateKeyBox,
    "privateKeyBox",
    MAX_PRIVATE_KEY_BOX
  );
  const result = await db
    .prepare(
      `UPDATE users SET public_key = ?, private_key_box = ?
       WHERE id = ? AND public_key IS NULL`
    )
    .bind(publicKey, privateKeyBox, user.id)
    .run();
  if (!result.meta?.changes) throw new HttpError(409, "keys_exist");
  return json({ ok: true });
}

// GET /api/users/key?email= -> { username, publicKey }
// To invite someone to a journal. Only signed-in users can ask.
export async function publicKey(db: D1Database, request: Request, url: URL) {
  await authenticate(db, request);
  const username = normalizeUsername(url.searchParams.get("email"));
  const row = await db
    .prepare(`SELECT username, public_key FROM users WHERE username = ? AND access_state = 'active'`)
    .bind(username)
    .first<{ username: string; public_key: string | null }>();
  if (!row) throw new HttpError(404, "no_such_user");
  if (!row.public_key) throw new HttpError(409, "user_has_no_keys");
  return json({ username: row.username, publicKey: row.public_key });
}

// PUT /api/account/password
// The client re-wraps its data key with the new password and sends the new
// bundle; notes themselves do not need re-encrypting. Other sessions end.
export async function changePassword(
  db: D1Database,
  secret: string,
  env: Env,
  request: Request
) {
  const user = await authenticate(db, request);
  const body = await readJson(request, 16 * 1024);
  await confirmAuthKey(user, body);
  const salt = requireBase64(body.newSalt, "newSalt", 16, 32);
  const authKey = requireBase64(body.newAuthKey, "newAuthKey", 32, 64);
  const keyBundle = requireString(
    body.newKeyBundle,
    "newKeyBundle",
    MAX_KEY_BUNDLE
  );
  // A new recovery key may be set at the same time; otherwise it is kept.
  const [recoveryVerifier, recoverySalt] =
    body.newRecoveryAuthKey === undefined
      ? [user.recovery_verifier, user.recovery_server_salt]
      : await recoveryColumns(body.newRecoveryAuthKey);
  // The keys depend on the account name, so changing it (to an e-mail
  // address) comes with new keys, like a new password.
  const username =
    body.newUsername === undefined
      ? user.username
      : normalizeEmail(body.newUsername);
  if (username !== user.username)
    throw new HttpError(403, "email_locked", "L’email identifica l’account approvato.");
  const serverSalt = randomBase64(16);
  await db.batch([
    db
      .prepare(
        `UPDATE users SET username = ?, salt = ?, verifier = ?, server_salt = ?,
         key_bundle = ?, recovery_verifier = ?, recovery_server_salt = ?
         WHERE id = ?`
      )
      .bind(
        username,
        salt,
        await verifier(serverSalt, authKey),
        serverSalt,
        keyBundle,
        recoveryVerifier,
        recoverySalt,
        user.id
      ),
    db
      .prepare(`DELETE FROM sessions WHERE user_id = ? AND token_hash != ?`)
      .bind(user.id, user.token_hash),
    db.prepare("DELETE FROM recovery_resets WHERE user_id = ?").bind(user.id)
  ]);
  return json({ ok: true });
}

/** Start a fresh encrypted account vault after proving control of the email.
 * The old vault cannot be decrypted without its recovery key. Keep the
 * account identity and access approval, but discard its live server data.
 */
export async function startOver(db: D1Database, env: Env, request: Request) {
  const body = await readJson(request, 16 * 1024);
  if (body.confirmDataLoss !== true) throw new HttpError(400, "confirmation_required");
  const username = normalizeEmail(body.username);
  const token = requireString(body.resetToken, "resetToken", 128);
  const salt = requireBase64(body.salt, "salt", 16, 32);
  const authKey = requireBase64(body.authKey, "authKey", 32, 64);
  const keyBundle = requireString(body.keyBundle, "keyBundle", MAX_KEY_BUNDLE);
  const recoveryKey = requireBase64(body.recoveryAuthKey, "recoveryAuthKey", 32, 64);
  const serverSalt = randomBase64(16);
  const passwordVerifier = await verifier(serverSalt, authKey);
  const [recoveryVerifier, recoverySalt] = await recoveryColumns(recoveryKey);
  // Claim the short-lived, single-use email token before changing any data.
  const claim = await db.prepare(`DELETE FROM recovery_resets
    WHERE token_hash = ? AND expires_at > ? AND user_id IN
      (SELECT id FROM users WHERE username = ? AND access_state = 'active')
    RETURNING user_id`).bind(await sha256(token), now(), username).first<{ user_id: number }>();
  if (!claim) throw new HttpError(403, "invalid_reset_link", "Collegamento scaduto o già utilizzato.");
  const id = claim.user_id;
  const files = env.FILES
    ? (await db.prepare("SELECT id FROM files WHERE user_id = ?").bind(id).all<{ id: string }>()).results
    : [];
  await db.batch([
    db.prepare(`UPDATE users SET salt = ?, verifier = ?, server_salt = ?, key_bundle = ?,
      recovery_verifier = ?, recovery_server_salt = ?, seq = 0, bytes = 0,
      public_key = NULL, private_key_box = NULL WHERE id = ?`)
      .bind(salt, passwordVerifier, serverSalt, keyBundle, recoveryVerifier, recoverySalt, id),
    db.prepare("DELETE FROM items WHERE user_id = ?").bind(id),
    db.prepare("DELETE FROM files WHERE user_id = ?").bind(id),
    db.prepare("DELETE FROM spaces WHERE user_id = ?").bind(id),
    db.prepare("DELETE FROM public_journals WHERE owner_id = ?").bind(id),
    db.prepare("DELETE FROM shares WHERE owner_id = ? OR member_id = ?").bind(id, id),
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
    db.prepare("DELETE FROM session WHERE userId = 'appo-u' || ?").bind(id),
    db.prepare("UPDATE hq_panel SET session_hash = NULL, expiry = NULL WHERE uid = ?").bind(id)
  ]);
  if (env.FILES) {
    const keys = files.map((file) => `${id}/${file.id}`);
    for (let i = 0; i < keys.length; i += 1000)
      await env.FILES.delete(keys.slice(i, i + 1000)).catch(() => console.error("Old attachment cleanup failed"));
  }
  return json({ ok: true });
}

// DELETE /api/account
export async function deleteAccount(
  db: D1Database,
  env: Env,
  request: Request
) {
  const user = await authenticate(db, request);
  if (isAdmin(env, user.username)) throw new HttpError(403, "protected_admin");
  const body = await readJson(request, 4 * 1024);
  await confirmAuthKey(user, body);
  await removeUser(db, env, user.id);
  return json({ ok: true });
}

/** Deletes an account and everything it stored, files included. */
export async function removeUser(db: D1Database, env: Env, userId: number) {
  if (env.FILES) {
    const files = await db
      .prepare(`SELECT id FROM files WHERE user_id = ?`)
      .bind(userId)
      .all<{ id: string }>();
    const keys = files.results.map((f) => `${userId}/${f.id}`);
    for (let i = 0; i < keys.length; i += 1000)
      await env.FILES.delete(keys.slice(i, i + 1000));
  }
  await db.batch([
    db.prepare(`DELETE FROM backup_shares WHERE owner_id = ? OR member_id = ?`).bind(userId, userId),
    db.prepare(`DELETE FROM backup_accounts WHERE user_id = ?`).bind(userId),
    db.prepare(`DELETE FROM items WHERE user_id = ?`).bind(userId),
    db.prepare(`DELETE FROM files WHERE user_id = ?`).bind(userId),
    db.prepare(`DELETE FROM spaces WHERE user_id = ?`).bind(userId),
    db.prepare("DELETE FROM public_journals WHERE owner_id = ?").bind(userId),
    db
      .prepare(`DELETE FROM shares WHERE owner_id = ? OR member_id = ?`)
      .bind(userId, userId),
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(userId),
    db.prepare("DELETE FROM recovery_resets WHERE user_id = ?").bind(userId),
    db.prepare(`DELETE FROM users WHERE id = ?`).bind(userId)
  ]);
}

export function quota(env: Env) {
  const value = Number(env.QUOTA_BYTES);
  return Number.isFinite(value) && value > 0 ? value : 250 * 1024 * 1024;
}
