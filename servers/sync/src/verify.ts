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
E-mail verification. When the site sets MAIL_FROM (a sender on a domain
verified in Resend) and RESEND_API_KEY, a new account, or a change of the
account's e-mail, needs a 6-digit code sent to that address. Without them
it is off and sign-up works as before (useful for development).

Codes are kept only as an HMAC, expire after 15 minutes and allow 5 tries.
*/

import { D1Database, Env } from "./types";
import { HttpError, hmac, json, normalizeEmail, readJson } from "./util";

const CODE_TTL = 15 * 60 * 1000;
const MAX_TRIES = 5;
/** Codes sent per address, and per IP, each hour. */
const SEND_PER_EMAIL = 5;
const SEND_PER_IP = 20;

export function verificationEnabled(env: Env) {
  return !!(env.MAIL_FROM && env.RESEND_API_KEY);
}

const codeHash = (secret: string, email: string, code: string) =>
  hmac(secret, `email-code:${email}:${code}`);

async function sentRecently(db: D1Database, key: string) {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM attempts WHERE key = ? AND at > ?`)
    .bind(key, Date.now() - 60 * 60 * 1000)
    .first<{ n: number }>();
  return row?.n || 0;
}

// POST /api/auth/email-code { email } -> sends a code to the address
export async function sendCode(
  db: D1Database,
  secret: string,
  env: Env,
  request: Request,
  ipKey: string
) {
  if (!verificationEnabled(env)) return json({ ok: true, required: false });
  const body = await readJson(request, 4 * 1024);
  const email = normalizeEmail(body.email);
  if (
    (await sentRecently(db, "code:" + email)) >= SEND_PER_EMAIL ||
    (await sentRecently(db, "codeip:" + ipKey)) >= SEND_PER_IP
  )
    throw new HttpError(
      429,
      "too_many_attempts",
      "Too many codes. Try again later."
    );

  const code = String(
    crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000
  ).padStart(6, "0");
  const t = Date.now();
  await db.batch([
    db
      .prepare(
        `INSERT OR REPLACE INTO email_codes (email, code_hash, expires_at, tries)
         VALUES (?, ?, ?, 0)`
      )
      .bind(email, await codeHash(secret, email, code), t + CODE_TTL),
    db
      .prepare(`INSERT INTO attempts (key, at) VALUES (?, ?)`)
      .bind("code:" + email, t),
    db
      .prepare(`INSERT INTO attempts (key, at) VALUES (?, ?)`)
      .bind("codeip:" + ipKey, t)
  ]);

  const res = await fetch(
    env.RESEND_API_URL || "https://api.resend.com/emails",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [email],
        subject: `Appojournal: il tuo codice è ${code}`,
        text: `Il tuo codice Appojournal è ${code}\nYour Appojournal code is ${code}\n\nScade tra 15 minuti. Se non l'hai chiesto tu, ignora questa email.\nIt expires in 15 minutes. If you did not ask for it, ignore this e-mail.`
      })
    }
  );
  if (!res.ok) {
    console.error("Resend", res.status, await res.text());
    throw new HttpError(502, "email_not_sent", "The e-mail could not be sent.");
  }
  return json({ ok: true, required: true });
}

/** Throws unless `code` is the valid code just sent to `email`. */
export async function checkCode(
  db: D1Database,
  secret: string,
  env: Env,
  email: string,
  code: unknown
) {
  if (!verificationEnabled(env)) return;
  if (typeof code !== "string" || !/^\d{6}$/.test(code.trim()))
    throw new HttpError(
      400,
      "email_code_required",
      "Enter the code sent to your e-mail."
    );
  const row = await db
    .prepare(
      `SELECT code_hash, expires_at, tries FROM email_codes WHERE email = ?`
    )
    .bind(email)
    .first<{ code_hash: string; expires_at: number; tries: number }>();
  if (!row || row.expires_at < Date.now() || row.tries >= MAX_TRIES)
    throw new HttpError(
      400,
      "email_code_expired",
      "The code has expired. Ask for a new one."
    );
  if (row.code_hash !== (await codeHash(secret, email, code.trim()))) {
    await db
      .prepare(`UPDATE email_codes SET tries = tries + 1 WHERE email = ?`)
      .bind(email)
      .run();
    throw new HttpError(400, "wrong_email_code", "Wrong code.");
  }
  await db.prepare(`DELETE FROM email_codes WHERE email = ?`).bind(email).run();
}
