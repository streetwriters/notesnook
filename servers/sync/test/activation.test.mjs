import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { build } = require("esbuild");
const b64 = (n) => randomBytes(n).toString("base64");

for (const viaCode of [true,false]) test("Activation protects populated accounts, code="+viaCode, async () => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("../pages-hq.ts", import.meta.url))],
    bundle: true, platform: "browser", format: "esm", write: false
  });
  const { default: worker } = await import(
    "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64") + "#" + viaCode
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

  env.FIRST_USER_ADMIN="true";
  env.ACTIVATION_FROM=adminEmail;
  env.ACTIVATION_TO="correct@example.org";
  env.MAIL_FROM="test@example.org";
  env.RESEND_API_KEY="test";
  let sent;
  const orig=globalThis.fetch;
  try {
    globalThis.fetch=async (_,opts)=>{sent=JSON.parse(opts.body);return new Response("ok")};
    const email=env.ACTIVATION_TO;
    assert.equal((await call("auth/recovery-email",{email})).status,200);
    const token=new URLSearchParams(sent.text.split("#")[1]).get("reset");
    assert.ok(token);
    const body={username:email,resetToken:token,salt:b64(16),authKey:b64(32),recoveryAuthKey:b64(32),keyBundle:"new"};
    sql.exec("UPDATE users SET seq=1");
    assert.equal((await call("auth/activate-admin",body)).status,403);
    sql.exec("UPDATE users SET seq=0");
    assert.equal((await call("auth/activate-admin",{...body,resetToken:"wrong"})).status,403);
    if (viaCode) {
      assert.equal((await call("auth/email-code",{email})).status,200);
      const emailCode=sent.subject.match(/[0-9]{6}/)[0];
      assert.equal((await call("auth/register",{...body,resetToken:undefined,emailCode})).status,201);
    } else assert.equal((await call("auth/activate-admin",body)).status,200);
    assert.equal((await call("auth/activate-admin",body)).status,403);
    assert.equal((await call("admin/login",body,{panel:true})).status,200);
  } finally {globalThis.fetch=orig}
});
