import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

test("HQ invites require an admin and verified email before activation", async () => {
  const { build } = createRequire(import.meta.url)("esbuild");
  const bundle = await build({ entryPoints: [fileURLToPath(new URL("../pages-hq.ts", import.meta.url))],
    bundle: true, platform: "browser", format: "esm", write: false });
  const dir = await mkdtemp(join(tmpdir(), "appojournal-invites-"));
  const file = join(dir, "worker.mjs");
  await writeFile(file, bundle.outputFiles[0].contents);
  const { default: worker } = await import(pathToFileURL(file).href);
  const sql = new DatabaseSync(":memory:");
  const DB = {
    async exec(query) { sql.exec(query); return { count: 1, duration: 0 }; },
    prepare(query) {
      let args = [];
      return {
        bind(...v) { args = v; return this; },
        first: async () => sql.prepare(query).get(...args),
        all: async () => ({ success: true, results: sql.prepare(query).all(...args), meta: { changes: 0 } }),
        async run() {
          const stmt = sql.prepare(query);
          if (/^\s*(SELECT|PRAGMA)/i.test(query) || /\bRETURNING\b/i.test(query))
            return { success: true, results: stmt.all(...args), meta: { changes: 0 } };
          const result = stmt.run(...args);
          return { success: true, results: [], meta: { changes: result.changes, last_row_id: Number(result.lastInsertRowid) } };
        }
      };
    },
    async batch(items) {
      sql.exec("BEGIN");
      try { const results = []; for (const item of items) results.push(await item.run());
        sql.exec("COMMIT"); return results;
      } catch (error) { sql.exec("ROLLBACK"); throw error; }
    }
  };
  const env = { DB, ADMIN_EMAIL: "admin@example.org", ADMIN_TEMP_PASSWORD: "test-only", MAIL_FROM: "test@example.org", RESEND_API_KEY: "test-only" };
  const ctx = { waitUntil: (p) => p.catch(() => {}) };
  const origin = "https://hq.digireale.com";
  async function call(path, method = "POST", body, cookie) {
    return worker.fetch(new Request(origin + "/api/" + path, { method,
      headers: { "Content-Type": "application/json", "X-HQ-Panel": "1", Origin: origin,
        ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body) }), env, ctx);
  }
  const b64 = (n) => randomBytes(n).toString("base64");
  const account = (username) => ({ username, salt: b64(16), authKey: b64(32), keyBundle: "cipher" });
  const originalFetch = globalThis.fetch;
  const mail = [];
  try {
    globalThis.fetch = async (url, options) => {
      if (String(url) !== "https://api.resend.com/emails") return originalFetch(url, options);
      mail.push(JSON.parse(options.body)); return new Response("ok");
    };
    const admin = account("admin@example.org");
    const setup = await (await call("auth/first-access", "POST", { email: admin.username, password: "test-only" })).json();
    assert.equal((await call("auth/register", "POST", { ...admin, ...setup })).status, 201);
    const signIn = await call("auth/sign-in/email", "POST", { email: admin.username, password: admin.authKey });
    assert.equal(signIn.status, 200, await signIn.clone().text());
    const login = await call("admin/login", "POST", { username: admin.username, authKey: admin.authKey });
    assert.equal(login.status, 200, await login.clone().text());
    const cookie = login.headers.get("set-cookie").split(";")[0];
    assert.equal((await call("admin/invites", "POST", { email: "person@example.org" })).status, 401);
    const invited = await call("admin/invites", "POST", { email: "person@example.org" }, cookie);
    assert.equal((await invited.json()).sent, true);
    assert.deepEqual(mail[0].to, ["person@example.org"]);
    assert.match(mail[0].text, /hq\?registrati=1#email=person%40example.org/);
    const user = account("person@example.org");
    assert.equal((await call("auth/register", "POST", { ...user, inviteOnly: true })).status, 400);
    await call("auth/email-code", "POST", { email: user.username });
    const code = mail.at(-1).subject.match(/\d{6}/)[0];
    assert.equal((await call("auth/register", "POST", { ...user, emailCode: code, inviteOnly: true })).status, 201);
    assert.equal((await (await call("admin/invites", "GET", undefined, cookie)).json()).invites.length, 0);
    const users = await (await call("admin/users", "GET", undefined, cookie)).json();
    assert.equal(users.users.find((u) => u.email === user.username).status, "active");
    await call("admin/invites", "POST", { email: "other@example.org" }, cookie);
    assert.equal((await call("admin/invites?email=other%40example.org", "DELETE", undefined, cookie)).status, 200);
    assert.equal((await call("auth/register", "POST", { ...account("other@example.org"), inviteOnly: true })).status, 403);
    assert.equal((await call("auth/register", "POST", account("ordinary@example.org"))).status, 400);
    env.MAIL_FROM = env.RESEND_API_KEY = undefined;
    assert.equal((await call("auth/register", "POST", account("ordinary@example.org"))).status, 202);
  } finally { globalThis.fetch = originalFetch; sql.close(); await rm(dir, { recursive: true, force: true }); }
});
