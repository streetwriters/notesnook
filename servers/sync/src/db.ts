/*
This file is part of Appojournal, a fork of the Notesnook project
(https://notesnook.com/).

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <http://www.gnu.org/licenses/>.
*/

import { D1Database } from "./types";
import { HttpError, randomBase64 } from "./util";
import { ensureBackupSchema } from "./backup-schema";

// The schema is created on first use, so a new D1 database needs no
// manual migration step. Every statement is idempotent.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS hq_invites (email TEXT PRIMARY KEY, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS hq_panel(uid INTEGER PRIMARY KEY,digest TEXT,reset_hash TEXT,deadline INTEGER,session_hash TEXT,expiry INTEGER)`,
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    salt TEXT NOT NULL,
    verifier TEXT NOT NULL,
    server_salt TEXT NOT NULL,
    key_bundle TEXT NOT NULL,
    recovery_verifier TEXT,
    recovery_server_salt TEXT,
    seq INTEGER NOT NULL DEFAULT 0,
    bytes INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS items (
    user_id INTEGER NOT NULL,
    id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    data TEXT,
    size INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, id)
  )`,
  `CREATE INDEX IF NOT EXISTS items_seq ON items (user_id, seq)`,
  `CREATE TABLE IF NOT EXISTS files (
    user_id INTEGER NOT NULL,
    id TEXT NOT NULL,
    size INTEGER NOT NULL,
    PRIMARY KEY (user_id, id)
  )`,
  `CREATE TABLE IF NOT EXISTS spaces (
    user_id INTEGER NOT NULL,
    id TEXT NOT NULL,
    meta TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, id)
  )`,
  `CREATE TABLE IF NOT EXISTS shares (
    owner_id INTEGER NOT NULL,
    space TEXT NOT NULL,
    member_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    key_box TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (owner_id, space, member_id)
  )`,
  `CREATE INDEX IF NOT EXISTS shares_member ON shares (member_id)`,
  `CREATE TABLE IF NOT EXISTS email_codes (
    email TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    tries INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS recovery_resets (
    user_id INTEGER PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS public_journals (
    owner_id INTEGER NOT NULL,
    space TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    snapshot TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (owner_id, space)
  )`,
  // Retain only address hashes after revocation, so old links cannot be taken over.
  `CREATE TABLE IF NOT EXISTS public_name_reservations (name_hash TEXT PRIMARY KEY)`,
  `CREATE TABLE IF NOT EXISTS public_name_aliases (name TEXT PRIMARY KEY, token TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS public_notes (
    owner_id INTEGER NOT NULL, space TEXT NOT NULL, note_id TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE, public_name TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL, text TEXT NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY (owner_id, space, note_id)
  )`,
  `CREATE TRIGGER IF NOT EXISTS public_note_alias_cleanup AFTER DELETE ON public_notes
    BEGIN DELETE FROM public_name_aliases WHERE token = OLD.slug; END`,
  `CREATE TRIGGER IF NOT EXISTS public_space_note_cleanup AFTER DELETE ON spaces
    BEGIN DELETE FROM public_notes WHERE owner_id = OLD.user_id AND space = OLD.id; END`,
  `CREATE TRIGGER IF NOT EXISTS public_user_note_cleanup AFTER DELETE ON users
    BEGIN DELETE FROM public_notes WHERE owner_id = OLD.id; END`,
  `CREATE TRIGGER IF NOT EXISTS public_journal_alias_cleanup AFTER DELETE ON public_journals
    BEGIN DELETE FROM public_name_aliases WHERE token = OLD.slug; END`,
  `CREATE TABLE IF NOT EXISTS attempts (key TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS attempts_key ON attempts (key, at)`
];

let ready: Promise<string> | undefined;

/**
 * Creates the tables if needed and returns the server secret (random,
 * generated once and kept in the database). The secret keys the HMACs that
 * hide IP addresses and make fake salts for unknown usernames.
 */
export function init(db: D1Database | undefined): Promise<string> {
  if (!db)
    throw new HttpError(
      503,
      "sync_not_configured",
      "Online sync is not set up on this server"
    );
  if (!ready) {
    ready = (async () => {
      await db.batch(SCHEMA.map((s) => db.prepare(s)));
      await migrate(db);
      await ensureBackupSchema(db);
      await db
        .prepare(`INSERT OR IGNORE INTO meta (key, value) VALUES ('secret', ?)`)
        .bind(randomBase64(32))
        .run();
      const row = await db
        .prepare(`SELECT value FROM meta WHERE key = 'secret'`)
        .first<{ value: string }>();
      if (!row) throw new Error("Server secret missing");
      return row.value;
    })().catch((e) => {
      ready = undefined;
      throw e;
    });
  }
  return ready;
}

/**
 * Upgrades databases created by older versions. Each step is safe to run
 * again (a failing ALTER means the column is already there).
 */
async function migrate(db: D1Database) {
  // v2: items belong to a "space" (one journal). '' is the first journal.
  await db
    .prepare(`ALTER TABLE items ADD COLUMN space TEXT NOT NULL DEFAULT ''`)
    .run()
    .catch(() => undefined);
  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS items_space_seq ON items (user_id, space, seq)`
    )
    .run();
  // v4: sharing. Users get a key pair; a journal's key changes ("epoch")
  // when it moves to its own key or a member is removed.
  for (const sql of [
    `ALTER TABLE users ADD COLUMN access_state TEXT NOT NULL DEFAULT 'active'`,
    `ALTER TABLE users ADD COLUMN public_key TEXT`,
    `ALTER TABLE users ADD COLUMN private_key_box TEXT`,
    `ALTER TABLE spaces ADD COLUMN epoch INTEGER NOT NULL DEFAULT 0`
  ])
    await db
      .prepare(sql)
      .run()
      .catch(() => undefined);
  // Public names are opt-in. Existing publications keep their old links.
  await db.prepare(`ALTER TABLE public_journals ADD COLUMN public_name TEXT`)
    .run().catch(() => undefined);
  await db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS public_journal_name
    ON public_journals (public_name) WHERE public_name IS NOT NULL`).run();
  // v3: when each item was last written, to show when a journal was saved.
  await db
    .prepare(`ALTER TABLE items ADD COLUMN updated_at INTEGER`)
    .run()
    .catch(() => undefined);
}
