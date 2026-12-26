import { authenticate } from "./auth";
import { spaceId } from "./spaces";
import { D1Database } from "./types";
import { HttpError, ITEM_ID_RE, json, randomBase64, readJson, sha256 } from "./util";

async function ownedNote(db: D1Database, request: Request, rawSpace: string, note: string) {
  const user = await authenticate(db, request);
  const space = spaceId(rawSpace);
  if (!ITEM_ID_RE.test(note)) throw new HttpError(400, "invalid_note");
  const exists = await db.prepare("SELECT 1 FROM spaces WHERE user_id = ? AND id = ?")
    .bind(user.id, space).first();
  if (!exists) throw new HttpError(404, "no_such_journal");
  return { owner: user.id, space, note };
}

export async function notePublicationInfo(db: D1Database, request: Request, space: string, note: string) {
  const key = await ownedNote(db, request, space, note);
  const row = await db.prepare("SELECT public_name, updated_at FROM public_notes WHERE owner_id = ? AND space = ? AND note_id = ?")
    .bind(key.owner, key.space, key.note).first<{ public_name: string; updated_at: number }>();
  return json({ publication: row ? { path: "/p/" + row.public_name, updatedAt: row.updated_at } : null });
}

export async function publishNote(db: D1Database, request: Request, space: string, note: string) {
  const key = await ownedNote(db, request, space, note);
  const body = await readJson(request, 850000);
  const { title, text, publicName } = body;
  if (body.confirmPublic !== true || typeof title !== "string" || title.length > 300 ||
      typeof text !== "string" || text.length > 200000 || typeof publicName !== "string" ||
      publicName.length < 3 || publicName.length > 60 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(publicName))
    throw new HttpError(400, "invalid_note_publication");
  const current = await db.prepare("SELECT slug, public_name FROM public_notes WHERE owner_id = ? AND space = ? AND note_id = ?")
    .bind(key.owner, key.space, key.note).first<{ slug: string; public_name: string }>();
  const transfer = body.replaceJournal === true
    ? await db.prepare("SELECT slug, public_name FROM public_journals WHERE owner_id = ? AND space = ? AND public_name = ?")
      .bind(key.owner, key.space, publicName).first<{ slug: string; public_name: string }>()
    : null;
  if (body.replaceJournal === true && (!transfer || current)) throw new HttpError(409, "public_name_taken");
  const ownAlias = current && await db.prepare("SELECT 1 FROM public_name_aliases WHERE name = ? AND token = ?")
    .bind(publicName, current.slug).first();
  if (current?.public_name !== publicName && !ownAlias && !transfer) {
    const reservation = await db.prepare("INSERT OR IGNORE INTO public_name_reservations (name_hash) VALUES (?)")
      .bind(await sha256("appojournal-public-name:", publicName)).run();
    if (!reservation.meta.changes) throw new HttpError(409, "public_name_taken");
  }
  const slug = current?.slug || transfer?.slug || randomBase64(24).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  await db.batch([
    ...(transfer ? [db.prepare("DELETE FROM public_journals WHERE owner_id = ? AND space = ? AND slug = ?")
      .bind(key.owner, key.space, transfer.slug)] : []),
    db.prepare(`INSERT OR IGNORE INTO public_name_aliases (name, token)
      SELECT public_name, slug FROM public_notes WHERE owner_id = ? AND space = ? AND note_id = ? AND public_name != ?`)
      .bind(key.owner, key.space, key.note, publicName),
    db.prepare("DELETE FROM public_name_aliases WHERE name = ? AND token = ?").bind(publicName, slug),
    db.prepare(`INSERT INTO public_notes (owner_id, space, note_id, slug, public_name, title, text, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(owner_id, space, note_id) DO UPDATE SET
      public_name = excluded.public_name, title = excluded.title, text = excluded.text, updated_at = excluded.updated_at`)
      .bind(key.owner, key.space, key.note, slug, publicName, title, text, Date.now())
  ]);
  return notePublicationInfo(db, request, space, note);
}

export async function unpublishNote(db: D1Database, request: Request, space: string, note: string) {
  const key = await ownedNote(db, request, space, note);
  await db.prepare("DELETE FROM public_notes WHERE owner_id = ? AND space = ? AND note_id = ?")
    .bind(key.owner, key.space, key.note).run();
  return json({ ok: true });
}

function escape(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export async function publicNotePage(db: D1Database, name: string, head: boolean, headers: Record<string, string>) {
  const oldToken = /^(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)?([A-Za-z0-9_-]{32})$/.exec(name)?.[1];
  if (oldToken) {
    const old = await db.prepare(`SELECT n.public_name FROM public_notes n JOIN users u ON u.id = n.owner_id
      JOIN spaces s ON s.user_id = n.owner_id AND s.id = n.space
      WHERE n.slug = ? AND u.access_state = 'active'`).bind(oldToken).first<{ public_name: string }>();
    if (old) return new Response(null, { status: 302, headers: { ...headers, Location: "/p/" + old.public_name } });
  }
  const row = await db.prepare(`SELECT n.title, n.text FROM public_notes n JOIN users u ON u.id = n.owner_id
    JOIN spaces s ON s.user_id = n.owner_id AND s.id = n.space
    WHERE n.public_name = ? AND u.access_state = 'active'`).bind(name).first<{ title: string; text: string }>();
  if (!row) {
    const alias = await db.prepare(`SELECT n.public_name FROM public_name_aliases a JOIN public_notes n ON n.slug = a.token
      JOIN users u ON u.id = n.owner_id JOIN spaces s ON s.user_id = n.owner_id AND s.id = n.space
      WHERE a.name = ? AND u.access_state = 'active'`).bind(name).first<{ public_name: string }>();
    return alias ? new Response(null, { status: 302, headers: { ...headers, Location: "/p/" + alias.public_name } }) : null;
  }
  const title = escape(row.title || "Nota");
  const html = '<!doctype html><html lang="it"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + " · Appojournal</title>" +
    '<style>body{margin:0;background:#eef3f8;color:#17324d;font:18px/1.65 system-ui,sans-serif}' +
    'main{max-width:760px;margin:auto;padding:20px;overflow-wrap:anywhere}header{font-weight:700;color:#24557d}' +
    'h1{font-size:clamp(28px,6vw,48px);line-height:1.2}.text{white-space:pre-wrap}</style></head><body><main>' +
    '<header>Appojournal · Nota pubblica in sola lettura</header><article><h1>' + title +
    '</h1><div class="text">' + escape(row.text) + '</div></article></main></body></html>';
  return new Response(head ? null : html, { headers });
}
