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
Shared journals. The owner of a journal invites another account by e-mail
and gives it "read" or "write" access. The journal's key travels inside
`key_box`, sealed on the owner's device with the member's public key: the
server stores it but cannot open it. The server only knows who shares
which journal id with whom, and with which permission.

Items of a shared journal stay in the owner's account (and count towards
the owner's storage). Members reach them with `?owner=<e-mail>&space=<id>`.
*/

import { authenticate } from "./auth";
import { spaceId } from "./spaces";
import { D1Database, User } from "./types";
import {
  HttpError,
  json,
  normalizeUsername,
  readJson,
  requireString
} from "./util";

const MAX_KEY_BOX = 8 * 1024;
const MAX_MEMBERS = 50;
const ROLES = new Set(["read", "write"]);
const apiId = (stored: string) => stored || "main";

export type Access = {
  ownerId: number;
  space: string;
  epoch: number;
  canWrite: boolean;
  isOwner: boolean;
};

export async function epochOf(db: D1Database, ownerId: number, space: string) {
  const row = await db
    .prepare(`SELECT epoch FROM spaces WHERE user_id = ? AND id = ?`)
    .bind(ownerId, space)
    .first<{ epoch: number }>();
  return row?.epoch || 0;
}

/**
 * Which account's journal a sync request is about, and what the signed-in
 * user may do with it. Throws 409 "journal_rekeyed" when the device uses an
 * old key of the journal (`epoch`), so it fetches the new one first.
 */
export async function resolveAccess(
  db: D1Database,
  user: User,
  url: URL
): Promise<Access> {
  const space = spaceId(url.searchParams.get("space"));
  const ownerName = url.searchParams.get("owner");
  let access: Access;
  if (!ownerName || normalizeUsername(ownerName) === user.username) {
    access = {
      ownerId: user.id,
      space,
      epoch: await epochOf(db, user.id, space),
      canWrite: true,
      isOwner: true
    };
  } else {
    const row = await db
      .prepare(
        `SELECT s.owner_id, s.role, COALESCE(sp.epoch, 0) AS epoch
         FROM shares s
         JOIN users o ON o.id = s.owner_id
         LEFT JOIN spaces sp ON sp.user_id = s.owner_id AND sp.id = s.space
         WHERE o.username = ? AND o.access_state = 'active' AND s.space = ? AND s.member_id = ?
           AND s.status = 'accepted'`
      )
      .bind(normalizeUsername(ownerName), space, user.id)
      .first<{ owner_id: number; role: string; epoch: number }>();
    if (!row) throw new HttpError(403, "not_shared");
    access = {
      ownerId: row.owner_id,
      space,
      epoch: row.epoch,
      canWrite: row.role === "write",
      isOwner: false
    };
  }
  const epoch = url.searchParams.get("epoch");
  if (epoch !== null && Number(epoch) !== access.epoch)
    throw new HttpError(409, "journal_rekeyed", String(access.epoch));
  return access;
}

async function ownSpace(db: D1Database, user: User, rawId: string) {
  const space = spaceId(rawId);
  const row = await db
    .prepare(`SELECT epoch FROM spaces WHERE user_id = ? AND id = ?`)
    .bind(user.id, space)
    .first<{ epoch: number }>();
  if (!row) throw new HttpError(404, "no_such_journal");
  return { space, epoch: row.epoch };
}

// POST /api/spaces/:id/reset -> { epoch }
// The owner moves the journal to a new key: its items are deleted (the
// device uploads them again, encrypted with the new key) and the epoch goes
// up, so other devices know to fetch the new key.
export async function reset(db: D1Database, request: Request, rawId: string) {
  const user = await authenticate(db, request);
  const { space } = await ownSpace(db, user, rawId);
  const { seq, epoch } = await readJson(request, 1024);
  if (!Number.isSafeInteger(seq) || Number(seq) < 0 ||
      !Number.isSafeInteger(epoch) || Number(epoch) < 0)
    throw new HttpError(400, "sync_checkpoint_required");
  // La verifica e il reset avvengono nello stesso batch. Se un altro
  // dispositivo ha scritto dopo il controllo, il quaderno resta intatto.
  const checkpoint = `EXISTS(SELECT 1 FROM spaces WHERE user_id = ? AND id = ? AND epoch = ?)
    AND NOT EXISTS(SELECT 1 FROM items WHERE user_id = ? AND space = ? AND seq > ?)`;
  const values = [user.id, space, epoch, user.id, space, seq];
  const results = await db.batch([
    db
      .prepare(`UPDATE users SET bytes = MAX(0, bytes - (
        SELECT COALESCE(SUM(size), 0) FROM items WHERE user_id = ? AND space = ?
      )) WHERE id = ? AND ${checkpoint}`)
      .bind(user.id, space, user.id, ...values),
    db.prepare(`DELETE FROM items WHERE user_id = ? AND space = ? AND ${checkpoint}`)
      .bind(user.id, space, ...values),
    db
      .prepare(
        `UPDATE spaces SET epoch = epoch + 1 WHERE user_id = ? AND id = ? AND ${checkpoint} RETURNING epoch`
      )
      .bind(user.id, space, ...values)
  ]);
  const updated = results[2].results[0] as { epoch: number } | undefined;
  if (!updated) throw new HttpError(409, "journal_changed");
  return json({ epoch: updated.epoch });
}

// GET /api/spaces/:id/shares -> { members: [{ email, publicKey, role, status }] }
export async function members(db: D1Database, request: Request, rawId: string) {
  const user = await authenticate(db, request);
  const { space } = await ownSpace(db, user, rawId);
  const rows = await db
    .prepare(
      `SELECT u.username, u.public_key, s.role, s.status FROM shares s
       JOIN users u ON u.id = s.member_id
       WHERE s.owner_id = ? AND s.space = ? ORDER BY s.created_at`
    )
    .bind(user.id, space)
    .all<{
      username: string;
      public_key: string | null;
      role: string;
      status: string;
    }>();
  return json({
    members: rows.results.map((r) => ({
      email: r.username,
      publicKey: r.public_key,
      role: r.role,
      status: r.status
    }))
  });
}

// POST /api/spaces/:id/shares { email, role, keyBox }
// Invites someone, or updates their permission or key. An accepted share
// stays accepted.
export async function invite(db: D1Database, request: Request, rawId: string) {
  const user = await authenticate(db, request);
  const { space } = await ownSpace(db, user, rawId);
  const body = await readJson(request, MAX_KEY_BOX + 2048);
  const email = normalizeUsername(body.email);
  const role = requireString(body.role, "role", 8);
  if (!ROLES.has(role)) throw new HttpError(400, "invalid_role");
  const keyBox = requireString(body.keyBox, "keyBox", MAX_KEY_BOX);
  const member = await db
    .prepare(`SELECT id, access_state FROM users WHERE username = ?`)
    .bind(email)
    .first<{ id: number; access_state: string }>();
  if (!member) throw new HttpError(404, "no_such_user");
  if (member.id === user.id) throw new HttpError(400, "cannot_share_with_self");
  if (member.access_state !== "active") {
    // Durante la rotazione il proprietario può aggiornare la chiave di una
    // condivisione già esistente. Un account sospeso non riceve nuovi inviti
    // né un cambio di ruolo e non può accedere fino alla riattivazione.
    const existing = await db.prepare(
      `SELECT role FROM shares WHERE owner_id = ? AND space = ? AND member_id = ?`
    ).bind(user.id, space, member.id).first<{ role: string }>();
    if (!existing || existing.role !== role)
      throw new HttpError(404, "no_such_user");
  }
  const count = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM shares WHERE owner_id = ? AND space = ? AND member_id != ?`
    )
    .bind(user.id, space, member.id)
    .first<{ n: number }>();
  if (count && count.n >= MAX_MEMBERS)
    throw new HttpError(409, "too_many_members");
  await db
    .prepare(
      `INSERT INTO shares (owner_id, space, member_id, role, key_box, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?)
       ON CONFLICT (owner_id, space, member_id) DO UPDATE SET
         role = excluded.role, key_box = excluded.key_box`
    )
    .bind(user.id, space, member.id, role, keyBox, Date.now())
    .run();
  return json({ ok: true });
}

// DELETE /api/spaces/:id/shares?email= -> the owner removes someone
export async function removeMember(
  db: D1Database,
  request: Request,
  rawId: string,
  url: URL
) {
  const user = await authenticate(db, request);
  const { space } = await ownSpace(db, user, rawId);
  const email = normalizeUsername(url.searchParams.get("email"));
  await db
    .prepare(
      `DELETE FROM shares WHERE owner_id = ? AND space = ?
       AND member_id = (SELECT id FROM users WHERE username = ?)`
    )
    .bind(user.id, space, email)
    .run();
  return json({ ok: true });
}

// GET /api/shares -> { shares: [{ owner, ownerKey, space, role, status, keyBox, epoch }] }
// Journals other people share with the signed-in user, invites included.
export async function mine(db: D1Database, request: Request) {
  const user = await authenticate(db, request);
  const rows = await db
    .prepare(
      `SELECT o.username AS owner, o.public_key AS owner_key, s.space, s.role,
              s.status, s.key_box, COALESCE(sp.epoch, 0) AS epoch
       FROM shares s
       JOIN users o ON o.id = s.owner_id
       LEFT JOIN spaces sp ON sp.user_id = s.owner_id AND sp.id = s.space
       WHERE s.member_id = ? AND o.access_state = 'active' ORDER BY s.created_at`
    )
    .bind(user.id)
    .all<{
      owner: string;
      owner_key: string | null;
      space: string;
      role: string;
      status: string;
      key_box: string;
      epoch: number;
    }>();
  return json({
    shares: rows.results.map((r) => ({
      owner: r.owner,
      ownerKey: r.owner_key,
      space: apiId(r.space),
      role: r.role,
      status: r.status,
      keyBox: r.key_box,
      epoch: r.epoch
    }))
  });
}

async function shareOf(
  db: D1Database,
  user: User,
  body: Record<string, unknown>,
  requireActiveOwner = false
) {
  const owner = normalizeUsername(body.owner);
  const space = spaceId(typeof body.space === "string" ? body.space : "");
  const row = await db
    .prepare(`SELECT id FROM users WHERE username = ? ${requireActiveOwner ? "AND access_state = 'active'" : ""}`)
    .bind(owner)
    .first<{ id: number }>();
  if (!row) throw new HttpError(404, "not_shared");
  return { ownerId: row.id, space, memberId: user.id };
}

// POST /api/shares/accept { owner, space }
export async function accept(db: D1Database, request: Request) {
  const user = await authenticate(db, request);
  const s = await shareOf(db, user, await readJson(request, 2048), true);
  const result = await db
    .prepare(
      `UPDATE shares SET status = 'accepted'
       WHERE owner_id = ? AND space = ? AND member_id = ?`
    )
    .bind(s.ownerId, s.space, s.memberId)
    .run();
  if (!result.meta?.changes) throw new HttpError(404, "not_shared");
  return json({ ok: true });
}

// POST /api/shares/leave { owner, space } -> decline an invite, or leave
export async function leave(db: D1Database, request: Request) {
  const user = await authenticate(db, request);
  const s = await shareOf(db, user, await readJson(request, 2048));
  await db
    .prepare(
      `DELETE FROM shares WHERE owner_id = ? AND space = ? AND member_id = ?`
    )
    .bind(s.ownerId, s.space, s.memberId)
    .run();
  return json({ ok: true });
}
