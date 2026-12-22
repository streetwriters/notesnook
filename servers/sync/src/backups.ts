import { requireAdmin } from "./admin";
import { createBackup } from "./backup-engine";
import type { D1Database, Env } from "./types";
import { HttpError, json, readJson } from "./util";

type Settings = {
  enabled: number; interval_hours: number; keep_count: number;
  last_success: number | null; heartbeat: number | null; last_error: string | null;
};
const intervals = [1, 5, 6, 12, 24, 168];
const tables = [
  ["accounts", "user_id,username,salt,key_bundle,public_key,private_key_box,seq"],
  ["spaces", "user_id,id,meta,created_at,epoch"],
  ["items", "user_id,id,seq,data,size,space,updated_at"],
  ["shares", "owner_id,space,member_id,role,key_box,status,created_at"]
] as const;

export async function backupSettings(db: D1Database, env: Env, request: Request) {
  await requireAdmin(db, env, request);
  const settings = await db.prepare("SELECT * FROM backup_settings WHERE id=1").first<Settings>();
  const runs = await db.prepare("SELECT id,created_at FROM backup_runs ORDER BY created_at DESC,rowid DESC LIMIT 30").all();
  return json({ settings, runs: runs.results });
}

export async function updateBackupSettings(db: D1Database, env: Env, request: Request) {
  await requireAdmin(db, env, request);
  const body = await readJson(request, 1024);
  if (typeof body.enabled !== "boolean" || !intervals.includes(body.intervalHours as number) ||
      !Number.isInteger(body.keepCount) || Number(body.keepCount) < 1 || Number(body.keepCount) > 30)
    throw new HttpError(400, "invalid_backup_settings");
  await db.prepare("UPDATE backup_settings SET enabled=?,interval_hours=?,keep_count=? WHERE id=1")
    .bind(body.enabled ? 1 : 0, body.intervalHours, body.keepCount).run();
  return json({ ok: true });
}

export async function manualBackup(db: D1Database, env: Env, request: Request) {
  await requireAdmin(db, env, request);
  const row = await db.prepare("SELECT last_success FROM backup_settings WHERE id=1").first<{last_success: number | null}>();
  if (row?.last_success && Date.now() - row.last_success < 60000)
    throw new HttpError(429, "backup_too_recent");
  return json({ id: await createBackup(db) });
}

/** Stream opaque encrypted records in pages. The browser encrypts the archive. */
export async function downloadBackup(db: D1Database, env: Env, request: Request, id: string) {
  await requireAdmin(db, env, request);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))
    throw new HttpError(400, "invalid_backup");
  const run = await db.prepare("SELECT created_at FROM backup_runs WHERE id=?").bind(id).first<{created_at: number}>();
  if (!run) throw new HttpError(404, "backup_missing");
  const counts = await db.batch(tables.map(([name]) =>
    db.prepare(`SELECT COUNT(*) AS n FROM backup_${name} WHERE run_id=?`).bind(id)));
  const expected = counts.map((r) => Number((r.results[0] as {n: number}).n));
  const encoder = new TextEncoder();
  let table = 0, cursor = 0, count = 0, started = false;
  const line = (value: unknown) => encoder.encode(JSON.stringify(value) + "\n");
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (!started) {
          started = true;
          controller.enqueue(line({ format: "appojournal-backup", version: 1, id, createdAt: run.created_at, counts: expected }));
          return;
        }
        while (table < tables.length) {
          const [name, columns] = tables[table];
          const result = await db.prepare(`SELECT rowid AS _rowid,${columns} FROM backup_${name}
            WHERE run_id=? AND rowid>? ORDER BY rowid LIMIT 8`).bind(id, cursor).all<Record<string, unknown>>();
          if (!result.results.length) {
            if (count !== expected[table]) throw new Error("Backup changed during download");
            table++; cursor = 0; count = 0;
            continue;
          }
          for (const row of result.results) {
            const { _rowid, ...record } = row;
            cursor = Number(_rowid); count++;
            controller.enqueue(line({ type: name, ...record }));
          }
          return;
        }
        if (!await db.prepare("SELECT id FROM backup_runs WHERE id=?").bind(id).first())
          throw new Error("Backup expired during download");
        controller.enqueue(line({ end: true }));
        controller.close();
      } catch (error) { controller.error(error); }
    }
  });
  return new Response(stream, { headers: {
    "Content-Type": "application/x-ndjson; charset=utf-8",
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"
  }});
}
