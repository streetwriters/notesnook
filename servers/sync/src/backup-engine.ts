import { ensureBackupSchema } from "./backup-schema";
import type { D1Database } from "./types";

/**
 * Il batch D1 copia i record cifrati in una transazione. Il cron può essere
 * richiamato ogni ora, mentre l'intervallo effettivo viene deciso nel database.
 * La conservazione elimina le copie meno recenti dopo una copia riuscita.
 */
export async function createBackup(db: D1Database, scheduled = false, scheduledTime = Date.now()) {
  await ensureBackupSchema(db);
  const now = Date.now(), id = crypto.randomUUID();
  if (scheduled)
    await db.prepare("UPDATE backup_settings SET heartbeat=? WHERE id=1").bind(now).run();
  const statements = [
    db.prepare(`INSERT INTO backup_runs(id,created_at)
      SELECT ?,? FROM backup_settings s JOIN backup_schedule c ON c.id=s.id WHERE s.id=1 AND
      (?=0 OR (s.enabled=1 AND (c.last_scheduled IS NULL OR c.last_scheduled <= ? - s.interval_hours*3600000)))`)
      .bind(id, now, scheduled ? 1 : 0, scheduledTime),
    db.prepare(`INSERT INTO backup_accounts(run_id,user_id,username,salt,key_bundle,public_key,private_key_box,seq)
      SELECT ?,id,username,salt,key_bundle,public_key,private_key_box,seq FROM users
      WHERE EXISTS(SELECT 1 FROM backup_runs WHERE id=?)`).bind(id, id),
    db.prepare(`INSERT INTO backup_spaces(run_id,user_id,id,meta,created_at,epoch)
      SELECT ?,user_id,id,meta,created_at,epoch FROM spaces
      WHERE EXISTS(SELECT 1 FROM backup_runs WHERE id=?)`).bind(id, id),
    db.prepare(`INSERT INTO backup_items(run_id,user_id,id,seq,data,size,space,updated_at)
      SELECT ?,user_id,id,seq,data,size,space,updated_at FROM items
      WHERE EXISTS(SELECT 1 FROM backup_runs WHERE id=?)`).bind(id, id),
    db.prepare(`INSERT INTO backup_shares(run_id,owner_id,space,member_id,role,key_box,status,created_at)
      SELECT ?,owner_id,space,member_id,role,key_box,status,created_at FROM shares
      WHERE EXISTS(SELECT 1 FROM backup_runs WHERE id=?)`).bind(id, id),
    db.prepare(`UPDATE backup_settings SET last_success=?,last_error=NULL
      WHERE id=1 AND EXISTS(SELECT 1 FROM backup_runs WHERE id=?)`).bind(now, id),
    db.prepare(`UPDATE backup_schedule SET last_scheduled=?
      WHERE id=1 AND ?=1 AND EXISTS(SELECT 1 FROM backup_runs WHERE id=?)`)
      .bind(scheduledTime, scheduled ? 1 : 0, id),
    db.prepare(`DELETE FROM backup_runs WHERE id NOT IN
      (SELECT id FROM backup_runs ORDER BY created_at DESC,rowid DESC
       LIMIT (SELECT keep_count FROM backup_settings WHERE id=1))`)
  ];
  try {
    const results = await db.batch(statements);
    return results[0].meta.changes ? id : null;
  } catch (error) {
    await db.prepare("UPDATE backup_settings SET last_error=? WHERE id=1")
      .bind("Backup non riuscito. Controllare i limiti e i registri Cloudflare.").run()
      .catch(() => undefined);
    throw error;
  }
}
