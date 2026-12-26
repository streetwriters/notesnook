import { requireAdmin, isAdmin } from "./admin";
import { checkLimit, recordAttempt } from "./auth";
import type { D1Database, Env } from "./types";
import { HttpError, hmac, json, normalizeEmail, publicOrigin, readJson } from "./util";
import { verificationEnabled } from "./verify";

export async function listInvites(db: D1Database, env: Env, request: Request) {
  await requireAdmin(db, env, request);
  const { results } = await db.prepare(`SELECT email, created_at AS createdAt
    FROM hq_invites WHERE email NOT IN (SELECT username FROM users)
    ORDER BY created_at DESC`).all();
  return json({ invites: results });
}

async function deliver(db: D1Database, secret: string, env: Env, request: Request, email: string) {
  const target = "invite:" + await hmac(secret, email);
  const admin = "invite-admin:" + await hmac(secret, (await requireAdmin(db, env, request)).username);
  await checkLimit(db, target, { max: 3, window: 3600000 });
  await checkLimit(db, admin, { max: 20, window: 3600000 });
  await recordAttempt(db, target, admin);
  const link = new URL("/hq?registrati=1", publicOrigin(env.PUBLIC_ORIGIN, new URL(request.url).origin));
  link.hash = new URLSearchParams({ email }).toString();
  try {
    const response = await fetch(env.RESEND_API_URL || "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.MAIL_FROM, to: [email], subject: "Invito ad Appojournal",
        text: `Sei stato invitato ad Appojournal. Apri questo collegamento per creare il tuo account: ${link.href}\n\nDovrai verificare l’indirizzo e scegliere una password personale.`
      })
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function addInvite(db: D1Database, secret: string, env: Env, request: Request, resend = false) {
  await requireAdmin(db, env, request);
  if (!verificationEnabled(env)) throw new HttpError(503, "email_unavailable");
  const { email: input } = await readJson(request, 1024);
  const email = normalizeEmail(input);
  if (isAdmin(env, email) || await db.prepare("SELECT id FROM users WHERE username = ?").bind(email).first())
    throw new HttpError(409, "account_exists");
  if (resend) {
    if (!await db.prepare("SELECT email FROM hq_invites WHERE email = ?").bind(email).first())
      throw new HttpError(404, "invite_missing");
  } else {
    await db.prepare("INSERT OR IGNORE INTO hq_invites(email, created_at) VALUES (?, ?)")
      .bind(email, Date.now()).run();
  }
  // Keep the invitation available for retry if delivery or rate limiting fails.
  try {
    return json({ ok: true, sent: await deliver(db, secret, env, request, email) });
  } catch (error) {
    if (error instanceof HttpError && error.status === 429) return json({ ok: true, sent: false, limited: true });
    throw error;
  }
}

export async function removeInvite(db: D1Database, env: Env, request: Request, url: URL) {
  await requireAdmin(db, env, request);
  const email = normalizeEmail(url.searchParams.get("email"));
  await db.prepare("DELETE FROM hq_invites WHERE email = ?").bind(email).run();
  return json({ ok: true });
}
