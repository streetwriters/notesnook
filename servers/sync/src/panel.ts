import { checkLimit, ipKey, recordAttempt } from "./auth";
import { isAdmin } from "./admin";
import { betterSession, betterSignIn, endBetterSession } from "./better-auth";
import { D1Database, Env } from "./types";
import { HttpError, hmac, normalizeEmail, randomBase64, readJson, sha256 } from "./util";

/** HQ uses the same Better Auth identity as the online account. */
export async function panel(db: D1Database, env: Env, secret: string, request: Request) {
  const body = await readJson(request, 4096);
  const email = normalizeEmail(body.username);
  const limit = "hq-login:" + await hmac(secret, email);
  const ip = "hq-login-ip:" + await ipKey(request, secret);
  await checkLimit(db, limit, { max: 8, window: 900000 });
  await checkLimit(db, ip, { max: 30, window: 900000 });
  const user = await db.prepare("SELECT id FROM users WHERE username = ? AND access_state = 'active'")
    .bind(email).first<{ id: number }>();
  if (!user || !isAdmin(env, email)) {
    await recordAttempt(db, limit, ip);
    throw new HttpError(401, "wrong_credentials");
  }
  try {
    if (typeof body.authKey !== "string") throw new Error("missing key");
    const token = await betterSignIn(db, request, email, body.authKey);
    const session = await betterSession(db, new Request(request.url, {
      headers: { Authorization: "Bearer " + token }
    }));
    if (!session) throw new Error("invalid session");
    // The HQ cookie has its own short lifetime; do not retain the temporary session.
    await endBetterSession(db, session.token_hash.slice(3));
  } catch (error) {
    await recordAttempt(db, limit, ip);
    if (error instanceof HttpError) throw error;
    throw new HttpError(401, "wrong_credentials");
  }
  const token = randomBase64(32);
  await db.prepare(`INSERT INTO hq_panel(uid,session_hash,expiry) VALUES(?,?,?)
    ON CONFLICT(uid) DO UPDATE SET session_hash=excluded.session_hash,expiry=excluded.expiry`)
    .bind(user.id, await sha256(token), Date.now() + 900000).run();
  return Response.json({ ok: true }, { headers: {
    "Cache-Control": "no-store",
    "Set-Cookie": `__Host-hqadmin=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900`
  }});
}
