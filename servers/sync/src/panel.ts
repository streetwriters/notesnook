import { checkLimit, recordAttempt, ipKey } from "./auth";
import { isAdmin } from "./admin";
import { Env, D1Database } from "./types";
import {
  readJson,
  normalizeEmail,
  randomBase64,
  requireBase64,
  sha256,
  safeEqual,
  hmac,
  HttpError,
  json
} from "./util";

const ttl = 900000;
export async function panel(
  db: D1Database,
  env: Env,
  secret: string,
  r: Request,
  action: string,
  wait: (p: Promise<unknown>) => void
) {
  const body = await readJson(r, 4096);
  const email = normalizeEmail(body.username);
  const ip = "hq:" + action + (await ipKey(r, secret));
  await checkLimit(db, ip, { max: 15, window: ttl });
  await recordAttempt(db, ip);
  const user = await db
    .prepare(
      "SELECT id,server_salt,verifier FROM users WHERE username=? AND access_state='active'"
    )
    .bind(email)
    .first<{ id: number; server_salt: string; verifier: string }>();
  const eligible = user && isAdmin(env, email);
  if (action === "forgot") {
    if (!env.RESEND_API_KEY || !env.MAIL_FROM)
      throw new HttpError(503, "mail_disabled");
    if (eligible) {
      const send = async () => {
        const token = randomBase64(32),
          t = Date.now();
        const row = await db
          .prepare(
            `INSERT INTO hq_panel(uid,reset_hash,deadline) VALUES(?,?,?)
         ON CONFLICT(uid) DO UPDATE SET reset_hash=excluded.reset_hash,deadline=excluded.deadline
         WHERE coalesce(deadline,0) < ? RETURNING uid`
          )
          .bind(user.id, await sha256(token), t + ttl, t + ttl - 300000)
          .first();
        if (!row) return;
        const link =
          "https://hq.digireale.com/hq#reset=" + encodeURIComponent(token);
        const result = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + env.RESEND_API_KEY,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            from: env.MAIL_FROM,
            to: [email],
            subject: "Reimposta la password del pannello HQ",
            text:
              "Per scegliere una nuova password per la gestione utenti, apri questo link entro 15 minuti. Puoi usarlo una sola volta.\n\n" +
              link +
              "\n\nLa password del diario resta invariata. Se non hai richiesto il cambio, ignora questo messaggio."
          })
        });
        if (!result.ok) throw Error("mail");
      };
      wait(send().catch(() => console.error("HQ reset delivery failed")));
    }
    return json({ ok: true });
  }
  const key = requireBase64(body.panelKey, "panelKey", 32, 64);
  const digest = await hmac(secret, "panel:" + email + ":" + key);
  if (action === "reset") {
    const hash = await sha256(requireBase64(body.token, "token", 32, 32));
    if (
      !eligible ||
      !(await db
        .prepare(
          `UPDATE hq_panel SET digest=?,reset_hash=NULL,deadline=NULL,session_hash=NULL WHERE uid=? AND reset_hash=? AND deadline>? RETURNING uid`
        )
        .bind(digest, user.id, hash, Date.now())
        .first())
    )
      throw new HttpError(400, "invalid_link");
    return json({ ok: true });
  }
  const limit = "hq-login:" + (await hmac(secret, email));
  await checkLimit(db, limit, { max: 8, window: ttl });
  const saved = await db
    .prepare("SELECT digest FROM hq_panel WHERE uid=?")
    .bind(user?.id ?? -1)
    .first<{ digest: string | null }>();
  const valid =
    eligible &&
    (saved?.digest
      ? safeEqual(saved.digest, digest)
      : safeEqual(
          user.verifier,
          await sha256(
            user.server_salt,
            ":",
            requireBase64(body.authKey, "authKey", 32, 64)
          )
        ));
  if (!valid) {
    await recordAttempt(db, limit);
    throw new HttpError(401, "wrong_credentials");
  }
  const token = randomBase64(32);
  const issued = await db
    .prepare(
      `INSERT INTO hq_panel(uid,session_hash,expiry) VALUES(?,?,?)
 ON CONFLICT(uid) DO UPDATE SET session_hash=excluded.session_hash,expiry=excluded.expiry WHERE digest IS ? RETURNING uid`
    )
    .bind(user.id, await sha256(token), Date.now() + ttl, saved?.digest ?? null)
    .first();
  if (!issued) throw new HttpError(401, "retry");
  return Response.json(
    { ok: true },
    {
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie":
          "__Host-hqadmin=" +
          token +
          "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900"
      }
    }
  );
}
