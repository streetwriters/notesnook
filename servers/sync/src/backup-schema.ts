import type { D1Database } from "./types";

// Snapshots contain the same encrypted values as the live sync tables.
const schema = [
  `CREATE TABLE IF NOT EXISTS backup_settings (
    id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL,
    interval_hours INTEGER NOT NULL, keep_count INTEGER NOT NULL,
    last_success INTEGER, heartbeat INTEGER, last_error TEXT)`,
  `INSERT OR IGNORE INTO backup_settings(id,enabled,interval_hours,keep_count)
    VALUES(1,1,5,7)`,
  `CREATE TABLE IF NOT EXISTS backup_schedule (
    id INTEGER PRIMARY KEY CHECK(id=1), last_scheduled INTEGER)`,
  `INSERT OR IGNORE INTO backup_schedule(id,last_scheduled)
    SELECT 1,CAST(last_success / 3600000 AS INTEGER)*3600000 FROM backup_settings WHERE id=1`,
  `CREATE TABLE IF NOT EXISTS backup_runs (
    id TEXT PRIMARY KEY, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS backup_accounts (
    run_id TEXT NOT NULL REFERENCES backup_runs(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    username TEXT NOT NULL, salt TEXT NOT NULL, key_bundle TEXT NOT NULL,
    public_key TEXT, private_key_box TEXT, seq INTEGER NOT NULL,
    PRIMARY KEY(run_id,user_id))`,
  `CREATE TABLE IF NOT EXISTS backup_spaces (
    run_id TEXT NOT NULL, user_id INTEGER NOT NULL, id TEXT NOT NULL,
    meta TEXT NOT NULL, created_at INTEGER NOT NULL, epoch INTEGER NOT NULL,
    PRIMARY KEY(run_id,user_id,id),
    FOREIGN KEY(run_id,user_id) REFERENCES backup_accounts(run_id,user_id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS backup_items (
    run_id TEXT NOT NULL, user_id INTEGER NOT NULL, id TEXT NOT NULL,
    seq INTEGER NOT NULL, data TEXT, size INTEGER NOT NULL, space TEXT NOT NULL,
    updated_at INTEGER,
    PRIMARY KEY(run_id,user_id,id),
    FOREIGN KEY(run_id,user_id) REFERENCES backup_accounts(run_id,user_id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS backup_shares (
    run_id TEXT NOT NULL, owner_id INTEGER NOT NULL, space TEXT NOT NULL,
    member_id INTEGER NOT NULL, role TEXT NOT NULL, key_box TEXT NOT NULL,
    status TEXT NOT NULL, created_at INTEGER NOT NULL,
    PRIMARY KEY(run_id,owner_id,space,member_id),
    FOREIGN KEY(run_id,owner_id) REFERENCES backup_accounts(run_id,user_id) ON DELETE CASCADE,
    FOREIGN KEY(run_id,member_id) REFERENCES backup_accounts(run_id,user_id) ON DELETE CASCADE)`,
  `CREATE INDEX IF NOT EXISTS backup_accounts_user ON backup_accounts(user_id)`,
  `CREATE INDEX IF NOT EXISTS backup_shares_member ON backup_shares(run_id,member_id)`
];

export async function ensureBackupSchema(db: D1Database) {
  await db.batch(schema.map((sql) => db.prepare(sql)));
}
