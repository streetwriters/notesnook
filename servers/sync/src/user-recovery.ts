import { activationTarget } from "./activation";
import { checkLimit, ipKey, recordAttempt } from "./auth";
import { isAdmin, requireAdmin } from "./admin";
import { D1Database, Env } from "./types";
import { HttpError, hmac, json, normalizeEmail, publicOrigin, randomBase64, readJson, sha256 } from "./util";

async function deliverRecovery(db: D1Database, env: Env, userId: number, email: string, requestedByAdmin: boolean, request: Request, activation = false) {
  if (!env.MAIL_FROM || !env.RESEND_API_KEY)
    throw new HttpError(503, "mail_disabled", "Servizio email non configurato.");
  const host = new URL(request.url).hostname;
  const fallback = host === "dev.digireale.com" || host === "digireale-dev.pages.dev" ||
    host.endsWith(".digireale-dev.pages.dev")
    ? new URL(request.url).origin
    : "https://hq.digireale.com";
  const origin = publicOrigin(env.PUBLIC_ORIGIN, fallback);
  const token = randomBase64(32);
  const tokenHash = await sha256(activation ? "activate:"+email+":"+token : token);
  await db.prepare(`INSERT INTO recovery_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at`)
    .bind(userId, tokenHash, Date.now() + 30 * 60 * 1000).run();
  const fragment = new URLSearchParams({ email, reset: token });
  if (activation) fragment.set("activate","1");
  const link = origin + "/hq?recupera=1#" + fragment.toString();
  const response = await fetch(env.RESEND_API_URL || "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.MAIL_FROM, to: [email], subject: "Appojournal: recupero della password",
      text: activation ? "Imposta la password amministratore di Appojournal entro 30 minuti. Il link è personale e monouso. Se non hai richiesto questa operazione, ignora il messaggio.\n\n"+link : (requestedByAdmin ? "L’amministratore HQ ha richiesto il recupero della tua password Appojournal." : "Hai richiesto il recupero della tua password Appojournal.") +
        "\n\nApri il collegamento entro 30 minuti. Puoi usare la chiave di recupero oppure, se l’hai persa, scegliere di ricominciare con un diario vuoto perdendo i dati online precedenti.\n\n" + link +
        "\n\nSe non riconosci la richiesta, ignora questa email."
    })
  });
  if (!response.ok) {
    await db.prepare("DELETE FROM recovery_resets WHERE user_id = ? AND token_hash = ?")
      .bind(userId, tokenHash).run();
    console.error("Recovery email provider rejected request", response.status);
    throw new HttpError(502, "email_not_sent", "Invio email non riuscito. Riprova più tardi.");
  }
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
  await checkLimit(db, target, { max: 6, window: 3600000 });
  await checkLimit(db, ip, { max: 20, window: 3600000 });
  await recordAttempt(db, target, ip);
  const initial = await activationTarget(db,env,email);
  if (initial) {
    await deliverRecovery(db,env,initial.id,email,false,request,true);
    return json({ok:true});
  }
  if (email === env.ACTIVATION_FROM) return json({ok:true});
  const user = await db.prepare("SELECT id FROM users WHERE username = ? AND access_state = 'active'")
    .bind(email).first<{ id: number }>();
  if (user) {
    const delivery = deliverRecovery(db, env, user.id, email, false, request).catch(() => console.error("Recovery email delivery failed"));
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
  const email = normalizeEmail(user.username);
  const targetLimit = "user-recovery:" + id;
  const adminLimit = "user-recovery-admin:" + await hmac(secret, admin.username);
  await checkLimit(db, targetLimit, { max: 3, window: 3600000 });
  await checkLimit(db, adminLimit, { max: 20, window: 3600000 });
  await recordAttempt(db, targetLimit, adminLimit);

  await deliverRecovery(db, env, id, email, true, request);
  return json({ ok: true });
}
