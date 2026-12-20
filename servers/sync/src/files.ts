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

// Attachments (images, PDFs) are encrypted on the device and stored as
// opaque blobs in R2, under the account id and a random file id.

import { authenticate, quota } from "./auth";
import { D1Database, Env } from "./types";
import { HttpError, ITEM_ID_RE, binary, json } from "./util";

const MAX_FILE_BYTES = 50 * 1024 * 1024;

function bucket(env: Env) {
  if (!env.FILES)
    throw new HttpError(
      503,
      "files_not_configured",
      "File storage is not set up"
    );
  return env.FILES;
}

function fileId(id: string) {
  if (!ITEM_ID_RE.test(id)) throw new HttpError(400, "invalid_file_id");
  return id;
}

// PUT /api/files/:id
export async function upload(
  db: D1Database,
  env: Env,
  request: Request,
  rawId: string
) {
  const files = bucket(env);
  const user = await authenticate(db, request);
  const id = fileId(rawId);
  const data = new Uint8Array(await readLimited(request, MAX_FILE_BYTES));
  if (data.length === 0) throw new HttpError(400, "empty_file");

  const old = await db
    .prepare(`SELECT size FROM files WHERE user_id = ? AND id = ?`)
    .bind(user.id, id)
    .first<{ size: number }>();
  const delta = data.length - (old?.size || 0);
  if (delta > 0 && user.bytes + delta > quota(env))
    throw new HttpError(507, "quota_exceeded", "Storage quota exceeded");

  await files.put(`${user.id}/${id}`, data);
  await db.batch([
    db
      .prepare(
        `INSERT INTO files (user_id, id, size) VALUES (?, ?, ?)
         ON CONFLICT (user_id, id) DO UPDATE SET size = excluded.size`
      )
      .bind(user.id, id, data.length),
    db
      .prepare(`UPDATE users SET bytes = MAX(0, bytes + ?) WHERE id = ?`)
      .bind(delta, user.id)
  ]);
  return json({ ok: true, size: data.length });
}

// GET /api/files/:id
export async function download(
  db: D1Database,
  env: Env,
  request: Request,
  rawId: string
) {
  const files = bucket(env);
  const user = await authenticate(db, request);
  const object = await files.get(`${user.id}/${fileId(rawId)}`);
  if (!object) throw new HttpError(404, "not_found");
  return binary(object.body, object.size);
}

// DELETE /api/files/:id
export async function remove(
  db: D1Database,
  env: Env,
  request: Request,
  rawId: string
) {
  const files = bucket(env);
  const user = await authenticate(db, request);
  const id = fileId(rawId);
  const old = await db
    .prepare(`DELETE FROM files WHERE user_id = ? AND id = ? RETURNING size`)
    .bind(user.id, id)
    .first<{ size: number }>();
  if (!old) throw new HttpError(404, "not_found");
  await files.delete(`${user.id}/${id}`);
  await db
    .prepare(`UPDATE users SET bytes = MAX(0, bytes - ?) WHERE id = ?`)
    .bind(old.size, user.id)
    .run();
  return json({ ok: true });
}

async function readLimited(request: Request, maxBytes: number) {
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > maxBytes) throw new HttpError(413, "too_large");
  if (!request.body) return new ArrayBuffer(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, "too_large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out.buffer;
}
