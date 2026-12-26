import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { build } = require("esbuild");
const b64 = (n) => randomBytes(n).toString("base64");

test("Simple enrollment", async () => {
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

  Object.assign(env,{FIRST_USER_ADMIN:"true",ACTIVATION_TO:adminEmail,PUBLIC_ORIGIN:origin,MAIL_FROM:"test@example.org",RESEND_API_KEY:"test"});
  const orig=globalThis.fetch;
  let sent;
  try {
    globalThis.fetch=async (_,opts)=>{sent=JSON.parse(opts.body);return new Response("ok")};
    const payload={...credentials,recoveryAuthKey:b64(32),recovery:Array(8).fill("abcdef12").join("-")};
    assert.equal((await call("auth/enroll",payload)).status,200);
    assert.ok(sent.text.includes(payload.recovery));
    const token=new URLSearchParams(sent.text.split("#")[1].split("\n")[0]).get("confirm");
    assert.equal((await call("auth/enroll",{token})).status,200);
    assert.equal((await call("auth/enroll",{token})).status,403);
    assert.equal((await call("admin/login",credentials,{panel:true})).status,200);
  } finally {globalThis.fetch=orig}
});
