import { checkLimit, ipKey, recordAttempt } from "./auth";
import { isAdmin, requireAdmin } from "./admin";
import { D1Database, Env } from "./types";
import { HttpError, hmac, json, normalizeEmail, readJson } from "./util";

async function deliverRecovery(env: Env, email: string, requestedByAdmin: boolean) {
  if (!env.MAIL_FROM || !env.RESEND_API_KEY)
    throw new HttpError(503, "mail_disabled", "Servizio email non configurato.");
  const link = "https://hq.digireale.com/hq?recupera=1#email=" + encodeURIComponent(email);
  const response = await fetch(env.RESEND_API_URL || "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.MAIL_FROM, to: [email], subject: "Appojournal: recupero della password",
      text: (requestedByAdmin ? "L’amministratore HQ ha richiesto il recupero della tua password Appojournal." : "Hai richiesto il recupero della tua password Appojournal.") +
        "\n\nApri il collegamento e usa la chiave di recupero che hai conservato per scegliere una nuova password.\n\n" + link +
        "\n\nSe non riconosci la richiesta, ignora questa email."
    })
  });
  if (!response.ok) throw new HttpError(502, "email_not_sent", "Invio email non riuscito. Riprova più tardi.");
}

/** An owner can request the form by email. The recovery key proves ownership. */
export async function requestUserRecovery(
  db: D1Database, secret: string, env: Env, request: Request,
  wait?: (promise: Promise<unknown>) => void
) {
  if (!env.MAIL_FROM || !env.RESEND_API_KEY) throw new HttpError(503, "mail_disabled");
  const email = normalizeEmail((await readJson(request, 1024)).email);
  const target = "recovery-email:" + await hmac(secret, email);
  const ip = "recovery-ip:" + await ipKey(request, secret);
  await checkLimit(db, target, { max: 3, window: 3600000 });
  await checkLimit(db, ip, { max: 20, window: 3600000 });
  await recordAttempt(db, target, ip);
  const user = await db.prepare("SELECT id FROM users WHERE username = ? AND access_state = 'active' AND recovery_verifier IS NOT NULL")
    .bind(email).first();
  if (user) {
    const delivery = deliverRecovery(env, email, false).catch(() => console.error("Recovery email delivery failed"));
    if (wait) wait(delivery); else await delivery;
  }
  return json({ ok: true });
}

/** Ask an account owner to reset their password using their recovery key. */
export async function sendUserRecovery(
  db: D1Database,
  secret: string,
  env: Env,
  request: Request
) {
  // Only a signed-in HQ panel can send these messages.
  if (!request.headers.get("Authorization")?.startsWith("Panel "))
    throw new HttpError(401, "panel_login_required");
  const admin = await requireAdmin(db, env, request);
  if (!env.MAIL_FROM || !env.RESEND_API_KEY)
    throw new HttpError(503, "mail_disabled", "Servizio email non configurato.");

  const { id } = await readJson(request, 1024);
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1)
    throw new HttpError(400, "invalid_user");
  const user = await db.prepare(
    "SELECT username, access_state, recovery_verifier FROM users WHERE id = ?"
  ).bind(id).first<{
    username: string;
    access_state: string;
    recovery_verifier: string | null;
  }>();
  if (!user || isAdmin(env, user.username) || user.access_state !== "active")
    throw new HttpError(400, "user_unavailable", "Account non disponibile per il recupero.");
  if (!user.recovery_verifier)
    throw new HttpError(409, "no_recovery_key", "L’account non dispone di una chiave di recupero.");
  const email = normalizeEmail(user.username);
  const targetLimit = "user-recovery:" + id;
  const adminLimit = "user-recovery-admin:" + await hmac(secret, admin.username);
  await checkLimit(db, targetLimit, { max: 3, window: 3600000 });
  await checkLimit(db, adminLimit, { max: 20, window: 3600000 });
  await recordAttempt(db, targetLimit, adminLimit);

  await deliverRecovery(env, email, true);
  return json({ ok: true });
}
