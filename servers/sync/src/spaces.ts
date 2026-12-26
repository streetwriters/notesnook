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

/*
A "space" is one journal (.appo) of an account. An account can hold several
journals. The journal's name and other details are in `meta`, which the
device encrypts: the server only sees a random id and an opaque blob.
The first journal of an account uses the id "main" (stored as '').
*/

import { authenticate, confirmAuthKey } from "./auth";
import { D1Database } from "./types";
import { HttpError, ITEM_ID_RE, json, readJson, requireString } from "./util";

const MAX_SPACES = 50;
const MAX_META = 4 * 1024;

/** API id -> stored id. */
export function spaceId(value: string | null | undefined): string {
  if (!value || value === "main") return "";
  if (!ITEM_ID_RE.test(value) || value.length > 64)
    throw new HttpError(400, "invalid_space");
  return value;
}

const apiId = (stored: string) => stored || "main";

// GET /api/spaces -> { spaces: [{ id, meta, createdAt, items, bytes, updatedAt }] }
export async function list(db: D1Database, request: Request) {
  const user = await authenticate(db, request);
  const rows = await db
    .prepare(
      `SELECT id, meta, created_at, epoch FROM spaces WHERE user_id = ? ORDER BY created_at`
    )
    .bind(user.id)
    .all<{ id: string; meta: string; created_at: number; epoch: number }>();
  // What each journal holds on the server (deletion markers not counted).
  const stats = await db
    .prepare(
      `SELECT space, COUNT(*) AS items, COALESCE(SUM(size), 0) AS bytes,
              MAX(updated_at) AS updated_at
       FROM items WHERE user_id = ? AND data IS NOT NULL GROUP BY space`
    )
    .bind(user.id)
    .all<{
      space: string;
      items: number;
      bytes: number;
      updated_at: number | null;
    }>();
  const bySpace = new Map(stats.results.map((s) => [s.space, s]));
  // Accounts made before journals had details: the first journal exists
  // as soon as it holds something.
  const list: {
    id: string;
    meta: string | null;
    created_at: number;
    epoch: number;
  }[] = rows.results;
  if (!list.some((r) => r.id === "") && bySpace.has(""))
    list.unshift({ id: "", meta: null, created_at: 0, epoch: 0 });
  return json({
    spaces: list.map((r) => ({
      id: apiId(r.id),
      meta: r.meta,
      createdAt: r.created_at,
      epoch: r.epoch || 0,
      items: bySpace.get(r.id)?.items || 0,
      bytes: bySpace.get(r.id)?.bytes || 0,
      updatedAt: bySpace.get(r.id)?.updated_at || undefined
    }))
  });
}

// PUT /api/spaces/:id { meta } -> creates or updates a journal's details
export async function put(db: D1Database, request: Request, rawId: string) {
  const user = await authenticate(db, request);
  const id = spaceId(rawId);
  const body = await readJson(request, MAX_META + 1024);
  const meta = requireString(body.meta, "meta", MAX_META);
  const count = await db
    .prepare(`SELECT COUNT(*) AS n FROM spaces WHERE user_id = ? AND id != ?`)
    .bind(user.id, id)
    .first<{ n: number }>();
  if (count && count.n >= MAX_SPACES)
    throw new HttpError(409, "too_many_journals", "Too many journals");
  await db
    .prepare(
      `INSERT INTO spaces (user_id, id, meta, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id, id) DO UPDATE SET meta = excluded.meta`
    )
    .bind(user.id, id, meta, Date.now())
    .run();
  return json({ ok: true, id: apiId(id) });
}

// DELETE /api/spaces/:id { authKey } -> deletes a journal and its items
export async function remove(db: D1Database, request: Request, rawId: string) {
  const user = await authenticate(db, request);
  const id = spaceId(rawId);
  const body = await readJson(request, 4 * 1024);
  await confirmAuthKey(user, body);
  const size = await db
    .prepare(
      `SELECT COALESCE(SUM(size), 0) AS n FROM items WHERE user_id = ? AND space = ?`
    )
    .bind(user.id, id)
    .first<{ n: number }>();
  await db.batch([
    db.prepare("DELETE FROM public_journals WHERE owner_id = ? AND space = ?").bind(user.id, id),
    db.prepare(`DELETE FROM backup_items WHERE user_id = ? AND space = ?`).bind(user.id, id),
    db.prepare(`DELETE FROM backup_spaces WHERE user_id = ? AND id = ?`).bind(user.id, id),
    db.prepare(`DELETE FROM backup_shares WHERE owner_id = ? AND space = ?`).bind(user.id, id),
    db
      .prepare(`DELETE FROM items WHERE user_id = ? AND space = ?`)
      .bind(user.id, id),
    db
      .prepare(`DELETE FROM spaces WHERE user_id = ? AND id = ?`)
      .bind(user.id, id),
    db
      .prepare(`DELETE FROM shares WHERE owner_id = ? AND space = ?`)
      .bind(user.id, id),
    db
      .prepare(`UPDATE users SET bytes = MAX(0, bytes - ?) WHERE id = ?`)
      .bind(size?.n || 0, user.id)
  ]);
  return json({ ok: true });
}
