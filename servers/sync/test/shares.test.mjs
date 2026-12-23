import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Esegue le API reali su un database SQLite in memoria, senza dati di produzione.
test("Condivisioni: account attivi, accettazione, ruoli e isolamento", async () => {
  const { build } = createRequire(import.meta.url)("esbuild");
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("../src/index.ts", import.meta.url))],
    bundle: true, platform: "browser", format: "esm", write: false
  });
  const dir = await mkdtemp(join(tmpdir(), "appojournal-shares-"));
  const file = join(dir, "api.mjs");
  await writeFile(file, bundle.outputFiles[0].contents);
  const { handleApi } = await import(pathToFileURL(file).href);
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
      try {
        const results = [];
        for (const item of items) results.push(await item.run());
        sql.exec("COMMIT");
        return results;
      } catch (error) { sql.exec("ROLLBACK"); throw error; }
    }
  };
  const env = { DB };
  const tokens = {};
  async function call(path, user, method = "GET", body) {
    return handleApi(new Request("https://hq.digireale.com/api/" + path, {
      method,
      headers: { "Content-Type": "application/json", ...(user ? { Authorization: "Bearer " + tokens[user] } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    }), env);
  }
  async function expect(status, ...args) {
    const response = await call(...args);
    assert.equal(response.status, status, await response.clone().text());
    return response.json();
  }
  try {
    await expect(200, "auth/params?username=owner%40example.org");
    const insert = sql.prepare("INSERT INTO users (username,salt,verifier,server_salt,key_bundle,created_at,access_state,public_key) VALUES (?,?,?,?,?,?,?,?)");
    for (const [name, state] of [["owner","active"],["writer","active"],["reader","active"],["pending","pending"],["suspended","suspended"]]) {
      const id = Number(insert.run(name + "@example.org", "s", "v", "s", "box", Date.now(), state, "public").lastInsertRowid);
      const token = randomBytes(32).toString("base64");
      tokens[name] = token;
      sql.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)")
        .run(createHash("sha256").update(token).digest("base64"), id, Date.now() + 3600000);
    }
    await expect(200, "spaces/main", "owner", "PUT", { meta: "cipher" });
    await expect(200, "spaces/private", "owner", "PUT", { meta: "private" });
    for (const [name, role] of [["writer","write"],["reader","read"]]) {
      await expect(200, "users/key?email=" + name + "%40example.org", "owner");
      await expect(200, "spaces/main/shares", "owner", "POST", { email: name + "@example.org", role, keyBox: "sealed" });
      await expect(403, "sync/pull?space=main&owner=owner%40example.org", name);
      await expect(200, "shares/accept", name, "POST", { owner: "owner@example.org", space: "main" });
    }
    for (const name of ["pending", "suspended"]) {
      await expect(404, "users/key?email=" + name + "%40example.org", "owner");
      await expect(404, "spaces/main/shares", "owner", "POST", { email: name + "@example.org", role: "write", keyBox: "sealed" });
      await expect(401, "shares", name);
    }
    await expect(404, "spaces/main/shares", "writer", "POST", { email: "reader@example.org", role: "write", keyBox: "sealed" });
    const main = "space=main&owner=owner%40example.org&epoch=0";
    await expect(200, "sync/push?" + main, "writer", "POST", { items: [{ id: "shared1", data: "cipher" }] });
    await expect(403, "sync/push?" + main, "reader", "POST", { items: [{ id: "shared2", data: "cipher" }] });
    assert.equal((await expect(200, "sync/pull?" + main, "reader")).items[0].id, "shared1");
    await expect(200, "sync/push?space=private", "owner", "POST", { items: [{ id: "private1", data: "secret" }] });
    await expect(403, "sync/push?" + main, "writer", "POST", { items: [{ id: "private1", data: "overwrite" }] });
    await expect(403, "sync/pull?space=private&owner=owner%40example.org", "writer");
    const checkpoint = (await expect(200, "sync/pull?space=main", "owner")).seq;
    await expect(409, "spaces/main/reset", "owner", "POST", { seq: checkpoint - 1, epoch: 0 });
    assert.equal((await expect(200, "sync/pull?space=main", "owner")).items[0].id, "shared1");
    await expect(400, "spaces/main/reset", "owner", "POST", {});
    sql.prepare("UPDATE users SET access_state='suspended' WHERE username='writer@example.org'").run();
    await expect(401, "sync/pull?" + main, "writer");
    await expect(200, "spaces/main/shares", "owner", "POST", { email: "writer@example.org", role: "write", keyBox: "new-key" });
    await expect(404, "spaces/main/shares", "owner", "POST", { email: "writer@example.org", role: "read", keyBox: "new-key" });
    sql.prepare("UPDATE users SET access_state='suspended' WHERE username='owner@example.org'").run();
    await expect(403, "sync/pull?" + main, "reader");
    assert.equal((await expect(200, "shares", "reader")).shares.length, 0);
    await expect(404, "shares/accept", "reader", "POST", { owner: "owner@example.org", space: "main" });
    sql.prepare("UPDATE users SET access_state='active' WHERE username IN ('owner@example.org','writer@example.org')").run();
    await expect(200, "spaces/main/shares?email=writer%40example.org", "owner", "DELETE");
    await expect(403, "sync/pull?" + main, "writer");
    await expect(403, "sync/push?" + main, "writer", "POST", { items: [{ id: "shared3", data: "cipher" }] });
    const reset = await expect(200, "spaces/main/reset", "owner", "POST", { seq: checkpoint, epoch: 0 });
    assert.equal(reset.epoch, 1);
    assert.equal((await expect(200, "sync/pull?space=main", "owner")).items.length, 0);
    assert.equal((await expect(200, "sync/pull?space=private", "owner")).items[0].id, "private1");
  } finally { sql.close(); await rm(dir, { recursive: true, force: true }); }
});
