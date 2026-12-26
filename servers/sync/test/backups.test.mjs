import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { encryptBackup } from "../../../apps/web/hq/backup-crypto.mjs";
const { build } = createRequire(import.meta.url)("esbuild");

test("scheduled snapshots obey retention and preserve encrypted records", async () => {
  const bundle = await build({ entryPoints: [fileURLToPath(new URL("../src/backup-engine.ts", import.meta.url))],
    bundle: true, format: "esm", platform: "node", write: false });
  const { createBackup } = await import("data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
  const sql = new DatabaseSync(":memory:");
  sql.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT,salt TEXT,key_bundle TEXT,public_key TEXT,private_key_box TEXT,seq INTEGER);
    CREATE TABLE spaces(user_id INTEGER,id TEXT,meta TEXT,created_at INTEGER,epoch INTEGER);
    CREATE TABLE items(user_id INTEGER,id TEXT,seq INTEGER,data TEXT,size INTEGER,space TEXT,updated_at INTEGER);
    CREATE TABLE shares(owner_id INTEGER,space TEXT,member_id INTEGER,role TEXT,key_box TEXT,status TEXT,created_at INTEGER);
    INSERT INTO users VALUES(1,'test@example.org','salt','wrapped-key',NULL,NULL,1);
    INSERT INTO spaces VALUES(1,'test','cipher-meta',1,0);
    INSERT INTO items VALUES(1,'item',1,'cipher-one',10,'test',1);`);
  const db = {
    prepare(query) {
      let args = [];
      return {
        bind(...a) { args = a; return this; },
        first: async () => sql.prepare(query).get(...args),
        all: async () => ({ results: sql.prepare(query).all(...args), meta: { changes: 0 } }),
        run: async () => ({ results: [], meta: { changes: sql.prepare(query).run(...args).changes } })
      };
    },
    async batch(statements) {
      sql.exec("BEGIN");
      try { const results = []; for (const statement of statements) results.push(await statement.run());
        sql.exec("COMMIT"); return results;
      } catch (error) { sql.exec("ROLLBACK"); throw error; }
    }
  };
  try {
    const start = Date.now();
    const period = 5 * 3600000;
    const first = await createBackup(db, true, start);
    assert.ok(first);
    assert.equal(await createBackup(db, true, start), null);
    sql.exec("UPDATE backup_settings SET keep_count=2; UPDATE items SET data='cipher-two'");
    const second = await createBackup(db, true, start + period);
    assert.notEqual(first, second);
    assert.equal(sql.prepare("SELECT data FROM backup_items WHERE run_id=?").get(first).data, "cipher-one");
    const third = await createBackup(db, true, start + 2 * period);
    assert.ok(third);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM backup_runs").get().n, 2);
    sql.exec("UPDATE backup_settings SET enabled=0,last_success=0");
    assert.equal(await createBackup(db, true, start + 3 * period), null);
    sql.exec("DELETE FROM users WHERE id=1");
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM backup_items").get().n, 0);
  } finally { sql.close(); }
});

test("download encrypts and offline utility authenticates the archive", async () => {
  const dir = await mkdtemp(join(tmpdir(), "appojournal-backup-"));
  const input = join(dir, "test.appobackup"), output = join(dir, "test.ndjson");
  const utility = fileURLToPath(new URL("../decrypt-backup.mjs", import.meta.url));
  const plain = '{"format":"appojournal-backup"}\n{"type":"items","data":"cipher"}\n{"end":true}\n';
  const password = "test-password-12345";
  try {
    const blob = await encryptBackup(new Response(plain).body, password);
    await writeFile(input, Buffer.from(await blob.arrayBuffer()));
    const decrypt = spawnSync(process.execPath, [utility, input, output, "--password-stdin"], { input: password, encoding: "utf8" });
    assert.equal(decrypt.status, 0, decrypt.stderr);
    assert.equal(await readFile(output, "utf8"), plain);
    await rm(output);
    const wrong = spawnSync(process.execPath, [utility, input, output, "--password-stdin"], { input: "wrong-password", encoding: "utf8" });
    assert.notEqual(wrong.status, 0);
    await assert.rejects(readFile(output));
    await assert.rejects(encryptBackup(new Response("incomplete").body, password));
  } finally { await rm(dir, { recursive: true, force: true }); }
});
