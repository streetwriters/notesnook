import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins";
import type { D1Database, User } from "./types";
import { HttpError, safeEqual, sha256 } from "./util";

// Better Auth riceve la chiave di autenticazione derivata sul dispositivo.
// La password originale e la chiave che decifra i quaderni restano sul client.
const schema = [
  `CREATE TABLE IF NOT EXISTS "user" (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, emailVerified INTEGER NOT NULL, image TEXT, createdAt DATE NOT NULL, updatedAt DATE NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS session (id TEXT PRIMARY KEY, expiresAt DATE NOT NULL, token TEXT NOT NULL UNIQUE, createdAt DATE NOT NULL, updatedAt DATE NOT NULL, ipAddress TEXT, userAgent TEXT, userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS account (id TEXT PRIMARY KEY, accountId TEXT NOT NULL, providerId TEXT NOT NULL, userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE, accessToken TEXT, refreshToken TEXT, idToken TEXT, accessTokenExpiresAt DATE, refreshTokenExpiresAt DATE, scope TEXT, password TEXT, createdAt DATE NOT NULL, updatedAt DATE NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS verification (id TEXT PRIMARY KEY, identifier TEXT NOT NULL, value TEXT NOT NULL, expiresAt DATE NOT NULL, createdAt DATE, updatedAt DATE)`,
  `CREATE TABLE IF NOT EXISTS rateLimit (id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, count INTEGER NOT NULL, lastRequest BIGINT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS session_user_idx ON session(userId)`,
  `CREATE INDEX IF NOT EXISTS account_user_idx ON account(userId)`,
  `CREATE INDEX IF NOT EXISTS verification_identifier_idx ON verification(identifier)`
];

type Context = { secret: string; ready: Promise<void>; instances: Map<string, ReturnType<typeof createAuth>> };
const contexts = new WeakMap<D1Database, Context>();

async function hashPassword(key: string) {
  const salt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  return `sha256$${salt}$${await sha256(salt, ":", key)}`;
}
async function verifyPassword({ hash, password }: { hash: string; password: string }) {
  const [algorithm, salt, digest] = hash.split("$");
  return algorithm === "sha256" && !!salt && !!digest &&
    safeEqual(await sha256(salt, ":", password), digest);
}

function createAuth(db: D1Database, secret: string, origin: string) {
  return betterAuth({
    appName: "Appojournal",
    baseURL: origin,
    basePath: "/api/auth",
    trustedOrigins: [origin],
    secret,
    database: db as never,
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 40,
      maxPasswordLength: 100,
      password: { hash: hashPassword, verify: verifyPassword }
    },
    session: { expiresIn: 30 * 86400, updateAge: 86400 },
    rateLimit: {
      enabled: true, storage: "database", window: 60, max: 60,
      customRules: { "/sign-in/email": { window: 900, max: 10 } }
    },
    advanced: {
      useSecureCookies: origin.startsWith("https:"), cookiePrefix: "appo",
      defaultCookieAttributes: { sameSite: "strict", httpOnly: true },
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] }
    },
    plugins: [bearer({ requireSignature: true })]
  });
}

/** Copy only authentication records. Journal data is untouched. */
export async function syncAuthAccounts(db: D1Database) {
  const active = `SELECT * FROM users WHERE access_state = 'active' AND instr(username, '@') > 0`;
  const t = new Date().toISOString();
  await db.batch([
    // Revoke sessions when a password changed or an account became inactive.
    db.prepare(`UPDATE hq_panel SET session_hash=NULL,expiry=NULL WHERE uid IN (
      SELECT u.id FROM users u LEFT JOIN account a ON a.userId = 'appo-u' || u.id AND a.providerId = 'credential'
      WHERE u.access_state != 'active' OR (a.password IS NOT NULL AND a.password != 'sha256$' || u.server_salt || '$' || u.verifier))`),
    db.prepare(`DELETE FROM session WHERE userId LIKE 'appo-u%' AND (userId NOT IN (SELECT 'appo-u' || id FROM (${active}))
      OR userId IN (SELECT a.userId FROM account a JOIN users u ON a.userId = 'appo-u' || u.id
      WHERE a.providerId = 'credential' AND a.password != 'sha256$' || u.server_salt || '$' || u.verifier))`),
    db.prepare(`DELETE FROM account WHERE userId LIKE 'appo-u%' AND userId NOT IN (SELECT 'appo-u' || id FROM (${active}))`),
    db.prepare(`DELETE FROM "user" WHERE id LIKE 'appo-u%' AND id NOT IN (SELECT 'appo-u' || id FROM (${active}))`),
    db.prepare(`INSERT INTO "user" (id,name,email,emailVerified,createdAt,updatedAt)
      SELECT 'appo-u' || id,username,username,1,strftime('%Y-%m-%dT%H:%M:%fZ',created_at / 1000.0,'unixepoch'),? FROM (${active}) WHERE true
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,email=excluded.email`).bind(t),
    db.prepare(`INSERT INTO account (id,accountId,providerId,userId,password,createdAt,updatedAt)
      SELECT 'appo-a' || id,'appo-u' || id,'credential','appo-u' || id,'sha256$' || server_salt || '$' || verifier,?,? FROM (${active}) WHERE true
      ON CONFLICT(id) DO UPDATE SET password=excluded.password,updatedAt=excluded.updatedAt`).bind(t, t)
  ]);
}

export async function initBetterAuth(db: D1Database, secret: string) {
  let context = contexts.get(db);
  if (!context) {
    const ready = (async () => {
      await db.batch(schema.map((sql) => db.prepare(sql)));
      await syncAuthAccounts(db);
    })();
    context = { secret, ready, instances: new Map() };
    contexts.set(db, context);
    void ready.catch(() => contexts.delete(db));
  }
  await context.ready;
}

function authFor(db: D1Database, request: Request) {
  const context = contexts.get(db);
  if (!context) throw Error("Better Auth non inizializzato");
  const origin = new URL(request.url).origin;
  let auth = context.instances.get(origin);
  if (!auth) {
    auth = createAuth(db, context.secret, origin);
    context.instances.set(origin, auth);
  }
  return auth;
}

export async function handleBetterAuth(db: D1Database, request: Request, path: string) {
  if (!["/api/auth/sign-in/email", "/api/auth/sign-out", "/api/auth/get-session"].includes(path))
    throw new HttpError(404, "not_found");
  if (path === "/api/auth/sign-in/email") await syncAuthAccounts(db);
  return authFor(db, request).handler(request);
}

export async function betterSignIn(db: D1Database, request: Request, email: string, key: string) {
  await syncAuthAccounts(db);
  const url = new URL("/api/auth/sign-in/email", request.url);
  const headers = new Headers({ "Content-Type": "application/json", Origin: url.origin });
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) headers.set("CF-Connecting-IP", ip);
  const response = await authFor(db, request).handler(new Request(url, {
    method: "POST", headers, body: JSON.stringify({ email, password: key })
  }));
  const token = response.headers.get("set-auth-token");
  if (!response.ok || !token)
    throw new HttpError(response.status === 429 ? 429 : 401, "wrong_credentials");
  return token;
}

export async function betterSession(db: D1Database, request: Request) {
  const session = await authFor(db, request).api.getSession({ headers: request.headers });
  if (!session) return undefined;
  const row = await db.prepare(`SELECT u.* FROM users u JOIN account a ON a.userId = 'appo-u' || u.id
    WHERE u.username = ? AND u.access_state = 'active' AND a.providerId = 'credential'
    AND a.password = 'sha256$' || u.server_salt || '$' || u.verifier`)
    .bind(session.user.email.toLowerCase()).first<User>();
  return row ? { ...row, token_hash: "ba:" + session.session.id } : undefined;
}

export function endBetterSession(db: D1Database, id: string) {
  return db.prepare("DELETE FROM session WHERE id = ?").bind(id).run();
}
