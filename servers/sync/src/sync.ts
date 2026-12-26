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
Sync is a simple change log per account. Each item is an opaque string
(ciphertext made on the device) under a random id. Every write gets the
next sequence number of the account, and a device asks for everything
after the last number it has seen. A null `data` is a deletion marker.
The server never sees what an item is: note, notebook, tag or setting.
Conflicts are resolved on the device, which can decrypt and compare.
*/

import { authenticate, quota } from "./auth";
import { D1Database, Env } from "./types";
import { HttpError, ITEM_ID_RE, json, readJson } from "./util";
import { resolveAccess } from "./shares";

const MAX_ITEMS_PER_PUSH = 100;
const MAX_ITEM_BYTES = 512 * 1024;
const MAX_PUSH_BYTES = 8 * 1024 * 1024;
const MAX_PULL_ITEMS = 500;
const MAX_PULL_BYTES = 4 * 1024 * 1024;

interface PushItem {
  id: string;
  data: string | null;
}

// POST /api/sync/push?space=&owner=&epoch=  { items: [{ id, data }] }  ->  { seq }
// `owner` (an e-mail) is set for a journal someone else shares with you.
export async function push(
  db: D1Database,
  env: Env,
  request: Request,
  url: URL
) {
  const user = await authenticate(db, request);
  const access = await resolveAccess(db, user, url);
  if (!access.canWrite) throw new HttpError(403, "read_only");
  const { ownerId, space } = access;
  const body = await readJson<{ items?: unknown }>(request, MAX_PUSH_BYTES);
  if (!Array.isArray(body.items) || body.items.length === 0)
    throw new HttpError(400, "invalid_items");
  if (body.items.length > MAX_ITEMS_PER_PUSH)
    throw new HttpError(413, "too_many_items");

  const items = new Map<string, PushItem>();
  for (const raw of body.items as Partial<PushItem>[]) {
    if (!raw || typeof raw.id !== "string" || !ITEM_ID_RE.test(raw.id))
      throw new HttpError(400, "invalid_item_id");
    if (raw.data !== null && typeof raw.data !== "string")
      throw new HttpError(400, "invalid_item_data");
    if (raw.data && raw.data.length > MAX_ITEM_BYTES)
      throw new HttpError(413, "item_too_large");
    // The last write of an id in one push wins.
    items.set(raw.id, { id: raw.id, data: raw.data ?? null });
  }
  const list = [...items.values()];

  // Work out how the stored size changes, to enforce the quota.
  const placeholders = list.map(() => "?").join(",");
  const existing = await db
    .prepare(
      `SELECT id, size, space FROM items WHERE user_id = ? AND id IN (${placeholders})`
    )
    .bind(ownerId, ...list.map((i) => i.id))
    .all<{ id: string; size: number; space: string }>();
  // Gli ID sono univoci per account. Un collaboratore non deve poter
  // sovrascrivere un elemento appartenente a un altro quaderno.
  if (existing.results.some((item) => item.space !== space))
    throw new HttpError(403, "wrong_journal");
  const oldSizes = new Map(existing.results.map((r) => [r.id, r.size]));
  let delta = 0;
  for (const item of list)
    delta += (item.data?.length || 0) - (oldSizes.get(item.id) || 0);
  // Shared journals count towards the owner's storage.
  const owner = access.isOwner
    ? user
    : await db
        .prepare(`SELECT bytes FROM users WHERE id = ?`)
        .bind(ownerId)
        .first<{ bytes: number }>();
  if (delta > 0 && (owner?.bytes || 0) + delta > quota(env))
    throw new HttpError(507, "quota_exceeded", "Storage quota exceeded");

  // Reserve a block of sequence numbers in one atomic statement, so two
  // devices pushing at the same time never get the same numbers.
  const reserved = await db
    .prepare(
      `UPDATE users SET seq = seq + ?, bytes = MAX(0, bytes + ?) WHERE id = ? RETURNING seq`
    )
    .bind(list.length, delta, ownerId)
    .first<{ seq: number }>();
  if (!reserved) throw new HttpError(401, "unauthorized");
  const first = reserved.seq - list.length + 1;
  const now = Date.now();

  await db.batch(
    list.map((item, i) =>
      db
        .prepare(
          `INSERT INTO items (user_id, id, seq, data, size, space, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id, id) DO UPDATE SET
             seq = excluded.seq, data = excluded.data, size = excluded.size,
             space = excluded.space, updated_at = excluded.updated_at`
        )
        .bind(
          ownerId,
          item.id,
          first + i,
          item.data,
          item.data?.length || 0,
          space,
          now
        )
    )
  );
  return json({ seq: reserved.seq });
}

// GET /api/sync/pull?space=&since=N&limit=M  ->  { items: [{ id, seq, data }], seq, more }
export async function pull(db: D1Database, request: Request, url: URL) {
  const user = await authenticate(db, request);
  const access = await resolveAccess(db, user, url);
  const { ownerId, space } = access;
  const since = Math.max(
    0,
    Math.floor(Number(url.searchParams.get("since")) || 0)
  );
  const limit = Math.min(
    MAX_PULL_ITEMS,
    Math.max(
      1,
      Math.floor(Number(url.searchParams.get("limit")) || MAX_PULL_ITEMS)
    )
  );
  const rows = await db
    .prepare(
      `SELECT id, seq, data FROM items WHERE user_id = ? AND space = ? AND seq > ?
       ORDER BY seq LIMIT ?`
    )
    .bind(ownerId, space, since, limit)
    .all<{ id: string; seq: number; data: string | null }>();

  // Keep responses small enough for slow phones.
  const items: typeof rows.results = [];
  let bytes = 0;
  for (const row of rows.results) {
    bytes += row.data?.length || 0;
    if (items.length > 0 && bytes > MAX_PULL_BYTES) break;
    items.push(row);
  }
  const last = items.length ? items[items.length - 1].seq : since;
  return json({
    items,
    seq: last,
    ...(!access.isOwner ? { role: access.canWrite ? "write" : "read" } : {}),
    more: items.length < rows.results.length || rows.results.length === limit
  });
}
