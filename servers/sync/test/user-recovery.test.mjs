import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { build } = require("esbuild");
const b64 = (n) => randomBytes(n).toString("base64");

test("HQ can email recovery instructions only to eligible accounts", async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("../pages-hq.ts", import.meta.url))],
    bundle: true, platform: "browser", format: "esm", write: false
  });
  const { default: worker } = await import(
    "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64")
  );
  const sql = new DatabaseSync(":memory:");
  const DB = {
    async exec(sqlText) { sql.exec(sqlText); return { count: 1, duration: 0 }; },
    prepare(query) {
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        first: () => sql.prepare(query).get(...args),
        all: () => ({ results: sql.prepare(query).all(...args), success: true, meta: { changes: 0 } }),
        async run() {
          const stmt = sql.prepare(query);
          if (/^\s*(SELECT|PRAGMA)/i.test(query) || /\bRETURNING\b/i.test(query))
            return { success: true, results: stmt.all(...args), meta: { changes: 0 } };
          const r = stmt.run(...args);
          return { success: true, results: [], meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } };
        }
      };
    },
    async batch(items) {
      sql.exec("BEGIN");
      try { const r = []; for (const item of items) r.push(await item.run()); sql.exec("COMMIT"); return r; }
      catch (error) { sql.exec("ROLLBACK"); throw error; }
    }
  };
  const env = { DB, ADMIN_EMAIL: "admin@example.org", ADMIN_TEMP_PASSWORD: "test-setup", ASSETS: { fetch: async (r) => new Response(new URL(r.url).pathname) } };
  const ctx = { waitUntil: (p) => p.catch(() => {}) };
  const origin = "https://hq.digireale.com";
  async function call(path, body, { cookie, bearer, method = "POST", panel = false } = {}) {
    const headers = { "Content-Type": "application/json", Origin: origin };
    if (cookie) headers.Cookie = cookie;
    if (bearer) headers.Authorization = "Bearer " + bearer;
    if (panel) headers["X-HQ-Panel"] = "1";
    return worker.fetch(new Request(origin + "/api/" + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body)
    }), env, ctx);
  }
  const adminEmail = "admin@example.org";
  const credentials = { username: adminEmail, salt: b64(16), authKey: b64(32), keyBundle: "encrypted" };
  const setup = await (await call("auth/first-access", { email: adminEmail, password: "test-setup" })).json();
  assert.equal((await call("auth/register", { ...credentials, ...setup })).status, 201);
  const signIn = await call("auth/sign-in/email", { email: adminEmail, password: credentials.authKey });
  assert.equal(signIn.status, 200, signIn.ok ? "" : await signIn.text());
  const adminLogin = await call("admin/login", { ...credentials, panelKey: b64(32) }, { panel: true });
  assert.equal(adminLogin.status, 200);
  const cookie = adminLogin.headers.get("set-cookie").split(";")[0];
  const user = { username: "utente@example.org", salt: b64(16), authKey: b64(32), recoveryAuthKey: b64(32), keyBundle: "user-encrypted" };
  assert.equal((await call("auth/register", user)).status, 202);
  assert.equal((await call("auth/sign-in/email", { email: user.username, password: user.authKey })).status, 401);
  const list = await (await call("admin/users", undefined, { method: "GET", panel: true, cookie })).json();
  const id = list.users.find((u) => u.email === user.username).id;
  assert.equal((await call("admin/users", { id, enabled: true }, { method: "PUT", panel: true, cookie })).status, 200);
  let sent;
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (_, options) => { sent = JSON.parse(options.body); return new Response("ok"); };
    env.MAIL_FROM = "Appojournal <noreply@example.org>";
    env.RESEND_API_KEY = "test-only";
    assert.equal((await call("admin/user-recovery", { id })).status, 403);
    assert.equal((await call("admin/user-recovery", { id }, { panel: true })).status, 401);
    assert.equal((await call("admin/user-recovery", { id }, { panel: true, cookie })).status, 200);
    assert.deepEqual(sent.to, [user.username]);
    assert.match(sent.text, /hq\?recupera=1#email=utente%40example.org/);
    assert.equal((await call("admin/user-recovery", { id: 1 }, { panel: true, cookie })).status, 400);
    for (let i = 0; i < 2; i++) assert.equal((await call("admin/user-recovery", { id }, { panel: true, cookie })).status, 200);
    assert.equal((await call("admin/user-recovery", { id }, { panel: true, cookie })).status, 429);
    assert.equal(await (await worker.fetch(new Request(origin + "/hq?recupera=1"), env, ctx)).text(), "/user-recovery");
    const login = await call("auth/login", { username: user.username, authKey: user.authKey });
    assert.equal(login.status, 200);
    const session = (await login.json()).token;
    assert.ok(session.includes("."));
    assert.equal((await call("account", undefined, { method: "GET", bearer: session })).status, 200);
    const newKey = b64(32);
    assert.equal((await call("account/password", {
      authKey: user.authKey, newSalt: b64(16), newAuthKey: newKey, newKeyBundle: "new-encrypted"
    }, { method: "PUT", bearer: session })).status, 200);
    assert.equal((await call("account", undefined, { method: "GET", bearer: session })).status, 401);
    assert.equal((await call("auth/login", { username: user.username, authKey: user.authKey })).status, 401);
    const fresh = await call("auth/login", { username: user.username, authKey: newKey });
    assert.equal(fresh.status, 200);
    const freshToken = (await fresh.json()).token;
    assert.equal((await call("auth/logout", {}, { bearer: freshToken })).status, 200);
    assert.equal((await call("account", undefined, { method: "GET", bearer: freshToken })).status, 401);
    // Synthetic ciphertext only.
    await DB.prepare("INSERT INTO spaces(user_id,id,meta,created_at,epoch) VALUES(?,?,?,?,?)")
      .bind(id, "space-test", "encrypted-meta", 1, 0).run();
    await DB.prepare("INSERT INTO items(user_id,id,seq,data,size,space) VALUES(?,?,?,?,?,?)")
      .bind(id, "item-test", 1, "encrypted-note", 14, "space-test").run();
    assert.equal((await call("admin/backups", undefined, { method: "GET" })).status, 403);
    assert.equal((await call("admin/backups", undefined, { method: "GET", panel: true })).status, 401);
    assert.equal((await call("admin/backups", { enabled: true, intervalHours: 6, keepCount: 2 },
      { method: "PUT", panel: true, cookie })).status, 200);
    const snapshot = await call("admin/backups", {}, { panel: true, cookie });
    assert.equal(snapshot.status, 200);
    const run = (await snapshot.json()).id;
    assert.equal((await call("admin/backups", {}, { panel: true, cookie })).status, 429);
    const download = await call("admin/backups/" + run + "/download", undefined,
      { method: "GET", panel: true, cookie });
    assert.equal(download.status, 200);
    const lines = (await download.text()).trim().split("\n").map(JSON.parse);
    assert.equal(lines[0].format, "appojournal-backup");
    assert.ok(lines.some((r) => r.type === "items" && r.data === "encrypted-note"));
    assert.ok(!lines.some((r) => "verifier" in r));
    assert.deepEqual(lines.at(-1), { end: true });
    // Starting over requires the emailed token and explicit confirmation.
    let delivery;
    await worker.fetch(new Request(origin + "/api/auth/recovery-email", {
      method: "POST", headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ email: user.username })
    }), env, { waitUntil: (p) => { delivery = p; } });
    await delivery;
    const link = new URL(sent.text.match(/https:\/\/[^\s]+/)[0]);
    const resetToken = new URLSearchParams(link.hash.slice(1)).get("reset");
    assert.ok(resetToken);
    const reset = { username: user.username, resetToken, salt: b64(16), authKey: b64(32),
      recoveryAuthKey: b64(32), keyBundle: "fresh-encrypted", confirmDataLoss: true };
    assert.equal((await call("auth/start-over", { ...reset, confirmDataLoss: false })).status, 400);
    assert.equal((await call("auth/start-over", { ...reset, resetToken: "invalid" })).status, 403);
    assert.equal((await call("auth/start-over", reset)).status, 200);
    assert.equal((await call("auth/start-over", reset)).status, 403);
    assert.equal(sql.prepare("SELECT count(*) AS n FROM items WHERE user_id = ?").get(id).n, 0);
    assert.equal(sql.prepare("SELECT count(*) AS n FROM spaces WHERE user_id = ?").get(id).n, 0);
    assert.equal((await call("auth/login", { username: user.username, authKey: newKey })).status, 401);
    assert.equal((await call("auth/login", { username: user.username, authKey: reset.authKey })).status, 200);
    // Accounts without a recovery key can still request an email to start over.
    sql.prepare("UPDATE users SET recovery_verifier = NULL, recovery_server_salt = NULL WHERE id = ?").run(id);
    await worker.fetch(new Request(origin + "/api/auth/recovery-email", {
      method: "POST", headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ email: user.username })
    }), env, { waitUntil: (p) => { delivery = p; } });
    await delivery;
    const secondLink = new URL(sent.text.match(/https:\/\/[^\s]+/)[0]);
    const secondToken = new URLSearchParams(secondLink.hash.slice(1)).get("reset");
    assert.ok(secondToken);
    sql.prepare("UPDATE recovery_resets SET expires_at = 0 WHERE user_id = ?").run(id);
    assert.equal((await call("auth/start-over", { ...reset, resetToken: secondToken })).status, 403);
    for (let i = 0; i < 4; i++) {
      const response = await call("auth/recovery-email", { email: user.username });
      assert.equal(response.status, 200);
    }
    assert.equal((await call("auth/recovery-email", { email: user.username })).status, 429);
  } finally {
    globalThis.fetch = originalFetch;
    sql.close();
  }
});
