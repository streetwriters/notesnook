import { authenticate } from "./auth";
import { spaceId } from "./spaces";
import { D1Database } from "./types";
import { HttpError, json, randomBase64, readJson, sha256 } from "./util";
import { publicNotePage } from "./public-notes";

type PublicNode = { title: string; text: string; children: PublicNode[] };
type Snapshot = { title: string; nodes: PublicNode[] };

// Keep the random publication token as the access key. The readable part can
// change with the title without invalidating links already shared.
export function publicTitleSlug(title: string): string {
  return title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60).replace(/-+$/g, "") || "quaderno";
}

function legacyPath(title: string, token: string) {
  return "/p/" + publicTitleSlug(title) + "/" + token;
}

function publicationPath(title: string, token: string, name: string | null) {
  return name ? "/p/" + name : legacyPath(title, token);
}

// Only the owner can publish their own journal. Published snapshots contain
// plain text, deliberately separate from the encrypted synchronization data.
async function ownedSpace(db: D1Database, request: Request, rawId: string) {
  const user = await authenticate(db, request);
  const space = spaceId(rawId);
  const exists = await db.prepare("SELECT 1 FROM spaces WHERE user_id = ? AND id = ?")
    .bind(user.id, space).first();
  if (!exists) throw new HttpError(404, "no_such_journal");
  return { owner: user.id, space };
}

function snapshotFrom(value: Record<string, unknown>): Snapshot {
  const validText = (v: unknown, limit: number): v is string =>
    typeof v === "string" && v.length <= limit;
  if (value.confirmPublic !== true || !validText(value.title, 160) || !Array.isArray(value.nodes))
    throw new HttpError(400, "invalid_publication");
  let count = 0;
  function nodesFrom(nodes: unknown[], depth: number): PublicNode[] {
    if (depth > 20) throw new HttpError(400, "publication_too_deep");
    return nodes.map((node) => {
      if (++count > 1000 || !node || typeof node !== "object")
        throw new HttpError(400, "invalid_publication");
      const n = node as Record<string, unknown>;
      if (!validText(n.title, 300) || !validText(n.text, 200000) || !Array.isArray(n.children))
        throw new HttpError(400, "invalid_publication");
      return { title: n.title, text: n.text, children: n.children.length ? nodesFrom(n.children, depth + 1) : [] };
    });
  }
  const snapshot = { title: value.title, nodes: nodesFrom(value.nodes, 1) };
  if (!snapshot.nodes.length || new TextEncoder().encode(JSON.stringify(snapshot)).length > 750000)
    throw new HttpError(400, "publication_too_large");
  return snapshot;
}

export async function publicationInfo(db: D1Database, request: Request, rawId: string) {
  const { owner, space } = await ownedSpace(db, request, rawId);
  const row = await db.prepare("SELECT slug, public_name, updated_at, json_extract(snapshot, '$.title') AS title FROM public_journals WHERE owner_id = ? AND space = ?")
    .bind(owner, space).first<{ slug: string; public_name: string | null; updated_at: number; title: string }>();
  return json({ publication: row ? { path: publicationPath(row.title || "", row.slug, row.public_name), updatedAt: row.updated_at } : null });
}

export async function publishJournal(db: D1Database, request: Request, rawId: string) {
  const { owner, space } = await ownedSpace(db, request, rawId);
  const body = await readJson(request, 800000);
  const snapshot = snapshotFrom(body);
  const requested = body.publicName;
  if (requested !== undefined && (body.confirmSemantic !== true || typeof requested !== "string" ||
      requested.length < 3 || requested.length > 60 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(requested)))
    throw new HttpError(400, "invalid_public_name");
  if (typeof requested === "string") {
    const current = await db.prepare("SELECT slug, public_name FROM public_journals WHERE owner_id = ? AND space = ?")
      .bind(owner, space).first<{ slug: string; public_name: string | null }>();
    const ownAlias = current && await db.prepare("SELECT 1 FROM public_name_aliases WHERE name = ? AND token = ?")
      .bind(requested, current.slug).first();
    if (current?.public_name !== requested && !ownAlias) {
      const reservation = await db.prepare("INSERT OR IGNORE INTO public_name_reservations (name_hash) VALUES (?)")
        .bind(await sha256("appojournal-public-name:", requested)).run();
      if (!reservation.meta.changes) throw new HttpError(409, "public_name_taken");
    }
  }
  const slug = randomBase64(24).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const updatedAt = Date.now();
  await db.prepare(`INSERT INTO public_journals (owner_id, space, slug, snapshot, updated_at)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT(owner_id, space) DO UPDATE SET
    snapshot = excluded.snapshot, updated_at = excluded.updated_at`)
    .bind(owner, space, slug, JSON.stringify(snapshot), updatedAt).run();
  if (typeof requested === "string") {
    await db.batch([
      db.prepare(`INSERT OR IGNORE INTO public_name_aliases (name, token)
        SELECT public_name, slug FROM public_journals
        WHERE owner_id = ? AND space = ? AND public_name IS NOT NULL AND public_name != ?`)
        .bind(owner, space, requested),
      db.prepare("DELETE FROM public_name_aliases WHERE name = ?").bind(requested),
      db.prepare("UPDATE public_journals SET public_name = ? WHERE owner_id = ? AND space = ?")
        .bind(requested, owner, space)
    ]);
  } else if (body.confirmSemantic === true) {
    // Keep an assigned address stable across updates and title changes.
    const base = publicTitleSlug(snapshot.title);
    const current = await db.prepare("SELECT public_name FROM public_journals WHERE owner_id = ? AND space = ?")
      .bind(owner, space).first<{ public_name: string | null }>();
    let assigned = !!current?.public_name;
    for (let n = 1; !assigned && n <= 50; n++) {
      const suffix = n === 1 ? "" : "-" + n;
      const candidate = base.slice(0, 60 - suffix.length).replace(/-+$/g, "") + suffix;
      const reservation = await db.prepare("INSERT OR IGNORE INTO public_name_reservations (name_hash) VALUES (?)")
        .bind(await sha256("appojournal-public-name:", candidate)).run();
      if (!reservation.meta.changes) continue;
      const result = await db.prepare("UPDATE OR IGNORE public_journals SET public_name = ? WHERE owner_id = ? AND space = ? AND public_name IS NULL")
        .bind(candidate, owner, space).run();
      assigned = result.meta.changes > 0;
      if (!assigned) {
        const concurrent = await db.prepare("SELECT public_name FROM public_journals WHERE owner_id = ? AND space = ?")
          .bind(owner, space).first<{ public_name: string | null }>();
        assigned = !!concurrent?.public_name;
      }
    }
    if (!assigned) throw new HttpError(409, "public_name_unavailable");
  }
  return publicationInfo(db, request, rawId);
}

export async function unpublishJournal(db: D1Database, request: Request, rawId: string) {
  const { owner, space } = await ownedSpace(db, request, rawId);
  await db.prepare("DELETE FROM public_journals WHERE owner_id = ? AND space = ?").bind(owner, space).run();
  return json({ ok: true });
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export async function publicJournalPage(db: D1Database, path: string, head = false) {
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
  };
  // A named address is public only after the owner explicitly opts in.
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path) && path.length <= 60) {
    const named = await db.prepare(`SELECT p.snapshot FROM public_journals p
      JOIN users u ON u.id = p.owner_id
      JOIN spaces s ON s.user_id = p.owner_id AND s.id = p.space
      WHERE p.public_name = ? AND u.access_state = 'active'`).bind(path).first<{ snapshot: string }>();
    if (named) return renderPublicJournal(named.snapshot, head, headers);
    const alias = await db.prepare(`SELECT p.public_name FROM public_name_aliases a
      JOIN public_journals p ON p.slug = a.token JOIN users u ON u.id = p.owner_id
      JOIN spaces s ON s.user_id = p.owner_id AND s.id = p.space
      WHERE a.name = ? AND u.access_state = 'active'`).bind(path).first<{ public_name: string }>();
    if (alias?.public_name)
      return new Response(null, { status: 302, headers: { ...headers, Location: "/p/" + alias.public_name } });
    const notePage = await publicNotePage(db, path, head, headers);
    if (notePage) return notePage;
  }
  // Continue to support /p/token and /p/title/token.
  const match = /^(?:([a-z0-9]+(?:-[a-z0-9]+)*)\/)?([A-Za-z0-9_-]{32})$/.exec(path);
  const label = match?.[1];
  const token = match?.[2];
  const row = token && (!label || label.length <= 60)
    ? await db.prepare(`SELECT p.snapshot, p.public_name FROM public_journals p JOIN users u ON u.id = p.owner_id
        JOIN spaces s ON s.user_id = p.owner_id AND s.id = p.space
        WHERE p.slug = ? AND u.access_state = 'active'`).bind(token).first<{ snapshot: string; public_name: string | null }>()
    : null;
  if (!row) {
    const notePage = await publicNotePage(db, path, head, headers);
    return notePage || new Response(head ? null : "Pubblicazione non disponibile.", { status: 404, headers });
  }
  const snapshot = JSON.parse(row.snapshot) as Snapshot;
  // Old links must also land on the readable URL in the browser.
  if (row.public_name || !label || label !== publicTitleSlug(snapshot.title)) {
    return new Response(null, { status: 302, headers: { ...headers, Location: publicationPath(snapshot.title, token!, row.public_name) } });
  }
  return renderPublicJournal(row.snapshot, head, headers);
}

function renderPublicJournal(data: string, head: boolean, headers: Record<string, string>) {
  const snapshot = JSON.parse(data) as Snapshot;
  function render(nodes: PublicNode[], depth: number): string {
    return nodes.map((n) => {
      const level = Math.min(depth + 2, 6);
      return "<section><h" + level + ">" + escapeHtml(n.title || "Senza titolo") + "</h" + level + ">" +
        (n.text ? '<div class="text">' + escapeHtml(n.text) + "</div>" : "") +
        render(n.children, depth + 1) + "</section>";
    }).join("");
  }
  const title = escapeHtml(snapshot.title || "Quaderno pubblico");
  const html = '<!doctype html><html lang="it"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + " · Appojournal</title>" +
    '<style>body{margin:0;background:#eef3f8;color:#17324d;font:17px/1.6 system-ui,sans-serif}' +
    'main{max-width:760px;margin:auto;padding:20px;overflow-wrap:anywhere}header{font-weight:700;color:#24557d}' +
    'section{border-left:2px solid #c5d5e4;padding-left:14px;margin:18px 0}.text{white-space:pre-wrap}' +
    'h1,h2,h3,h4,h5,h6{line-height:1.25}h1{font-size:clamp(28px,6vw,48px)}</style></head><body><main>' +
    '<header>Appojournal · Quaderno pubblico in sola lettura</header><h1>' + title + "</h1>" +
    render(snapshot.nodes, 0) + "</main></body></html>";
  return new Response(head ? null : html, { headers });
}
