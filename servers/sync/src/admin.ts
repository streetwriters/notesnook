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
The site's administrator. ADMIN_EMAIL names the admin account (one or more
addresses, comma-separated). The admin can list the accounts (e-mail,
creation date, space used, number of journals) and delete an account. Like
everyone else, the admin cannot read any journal: they are encrypted with
keys that never reach the server.

First access: the admin account is not created in advance (its keys must be
made on the admin's device). The site owner sets ADMIN_TEMP_PASSWORD as a
secret. Signing in with the admin e-mail and that temporary password, before
the account exists, returns a short-lived setup token; the app then makes
the person choose a new password at once and creates the account with it.
The temporary password never becomes the account's password, and stops
working once the account exists.
*/

import { authenticate, ipKey, removeUser } from "./auth";
import { D1Database, Env } from "./types";
import { HttpError, hmac, json, normalizeEmail, readJson, sha256 } from "./util";

const SETUP_TTL = 30 * 60 * 1000;

/** Persist the first account's identity so privileges never move on restart. */
export async function resolveAdmin(db: D1Database, env: Env): Promise<Env> {
  if (env.FIRST_USER_ADMIN !== "true") return env;
  let owner = await db.prepare("SELECT value FROM meta WHERE key = 'first_admin_email'")
    .first<{ value: string }>();
  if (!owner) {
    // Existing installations keep their first registered account.
    await db.prepare(`INSERT OR IGNORE INTO meta (key, value)
      SELECT 'first_admin_email', username FROM users ORDER BY id LIMIT 1`).run();
    owner = await db.prepare("SELECT value FROM meta WHERE key = 'first_admin_email'")
      .first<{ value: string }>();
  }
  return { ...env, ADMIN_EMAIL: owner?.value || "" };
}

export function adminEmails(env: Env) {
  return (env.ADMIN_EMAIL || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdmin(env: Env, username: string) {
  return adminEmails(env).includes(username.toLowerCase());
}

async function sameText(secret: string, a: string, b: string) {
  // Compares HMACs, so the time taken says nothing about the password.
  return (await hmac(secret, "cmp:" + a)) === (await hmac(secret, "cmp:" + b));
}

const setupToken = (secret: string, email: string, expires: number) =>
  hmac(secret, `admin-setup:${email}:${expires}`);

// POST /api/auth/first-access { email, password } -> { setupToken }
export async function firstAccess(
  db: D1Database,
  secret: string,
  env: Env,
  request: Request
) {
  const body = await readJson(request, 4 * 1024);
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  const ip = await ipKey(request, secret);
  const fails = await db
    .prepare(`SELECT COUNT(*) AS n FROM attempts WHERE key = ? AND at > ?`)
    .bind("first:" + ip, Date.now() - 60 * 60 * 1000)
    .first<{ n: number }>();
  if ((fails?.n || 0) >= 10) throw new HttpError(429, "too_many_attempts");

  const temp = env.ADMIN_TEMP_PASSWORD || env.HQ_SETUP_HASH || "";
  const exists = await db
    .prepare(`SELECT id FROM users WHERE username = ?`)
    .bind(email)
    .first();
  if (
    !temp ||
    exists ||
    !isAdmin(env, email) ||
    !(await sameText(secret, env.ADMIN_TEMP_PASSWORD ? password : await sha256(password), temp))
  ) {
    await db
      .prepare(`INSERT INTO attempts (key, at) VALUES (?, ?)`)
      .bind("first:" + ip, Date.now())
      .run();
    throw new HttpError(404, "no_first_access");
  }
  const expires = Date.now() + SETUP_TTL;
  return json({
    setupToken: `${expires}.${await setupToken(secret, email, expires)}`
  });
}

/** Throws unless `token` came from firstAccess for this e-mail. */
export async function checkSetupToken(
  secret: string,
  env: Env,
  email: string,
  token: unknown
) {
  const [expires, mac] = typeof token === "string" ? token.split(".", 2) : [];
  const t = Number(expires);
  if (
    !isAdmin(env, email) ||
    !mac ||
    !(t > Date.now()) ||
    mac !== (await setupToken(secret, email, t))
  )
    throw new HttpError(403, "bad_setup_token");
}

export async function requireAdmin(db: D1Database, env: Env, request: Request) {
  const auth=request.headers.get("Authorization");
  if(auth?.startsWith("Panel ")){
    const row=await db.prepare("SELECT username FROM users JOIN hq_panel ON users.id=hq_panel.uid WHERE session_hash=? AND expiry>? AND access_state='active'").bind(await sha256(auth.slice(6)),Date.now()).first<{username:string}>();
    if(!row||!isAdmin(env,row.username))throw new HttpError(401,"expired");
    return row;
  }
  const user = await authenticate(db, request);
  if(await db.prepare("SELECT uid FROM hq_panel WHERE uid=? AND digest IS NOT NULL").bind(user.id).first())throw new HttpError(403,"panel_login_required");
  if (!isAdmin(env, user.username)) throw new HttpError(403, "not_admin");
  return user;
}

// GET /api/admin/users -> { users: [{ email, createdAt, bytes, journals, shares }] }
export async function listUsers(db: D1Database, env: Env, request: Request) {
  await requireAdmin(db, env, request);
  const { results } = await db
    .prepare(
      `SELECT u.id, u.access_state AS status, u.username AS email, u.created_at AS createdAt, u.bytes AS bytes,
        (u.recovery_verifier IS NOT NULL) AS canRecover,
        (SELECT COUNT(*) FROM spaces s WHERE s.user_id = u.id) AS journals,
        (SELECT COUNT(*) FROM shares h WHERE h.owner_id = u.id) AS shares
       FROM users u ORDER BY u.created_at DESC`
    )
    .all<{
      email: string;
      canRecover: number;
      createdAt: number;
      bytes: number;
      journals: number;
      shares: number;
    }>();
  return json({
    users: results.map((u) => ({ ...u, isAdmin: isAdmin(env, u.email) }))
  });
}

// DELETE /api/admin/users?email= -> deletes that account and its data
export async function deleteUser(
  db: D1Database,
  env: Env,
  request: Request,
  url: URL
) {
  const admin = await requireAdmin(db, env, request);
  const email = normalizeEmail(url.searchParams.get("email") || "");
  if (isAdmin(env, email)) throw new HttpError(403, "protected_admin");
  if (email === admin.username) throw new HttpError(400, "cannot_delete_self");
  const row = await db
    .prepare(`SELECT id FROM users WHERE username = ?`)
    .bind(email)
    .first<{ id: number }>();
  if (!row) throw new HttpError(404, "no_such_user");
  await removeUser(db, env, row.id);
  return json({ ok: true });
}

export async function setAccess(db: D1Database, env: Env, request: Request) {
  await requireAdmin(db, env, request);
  const { id, enabled } = await readJson(request, 1024);
  if (typeof id !== "number" || !Number.isSafeInteger(id) || typeof enabled !== "boolean")
    throw new HttpError(400, "bad_access_request");
  const user = await db.prepare("SELECT username FROM users WHERE id = ?")
    .bind(id).first<{ username: string }>();
  if (!user) throw new HttpError(404, "no_such_user");
  if (isAdmin(env, user.username)) throw new HttpError(403, "protected_admin");
  const update = db.prepare("UPDATE users SET access_state = ? WHERE id = ?")
    .bind(enabled ? "active" : "suspended", id);
  await db.batch(enabled ? [update] : [
    update, db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id)
  ]);
  return json({ ok: true });
}
export async function requireFreshPanelAdmin(db:D1Database,env:Env,request:Request){const user=await requireAdmin(db,env,request);const auth=request.headers.get("Authorization")||"";if(!auth.startsWith("Panel "))throw new HttpError(403,"step_up_required");const row=await db.prepare("SELECT expiry FROM hq_panel WHERE session_hash=?").bind(await sha256(auth.slice(6))).first<{expiry:number}>();if(!row||Number(row.expiry)-Date.now()<600000)throw new HttpError(403,"step_up_required");return user;}
