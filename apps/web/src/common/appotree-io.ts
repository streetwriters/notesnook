/*
This file is part of the Notesnook project (https://notesnook.com/)

Copyright (C) 2023 Streetwriters (Private) Limited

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

/**
 * Bring notes over from Appotree (its JSON backups, plain or with a
 * password, and OPML outlines) and export the tree as OPML 2.0, the same
 * format Appotree writes.
 */

import { saveAs } from "file-saver";
import { db } from "./db";
import {
  TreeParent,
  createFolderIn,
  getTreeChildren,
  refreshStores
} from "./note-tree";

export type ImportedNode = {
  title: string;
  /** HTML for the note body. */
  html: string;
  children: ImportedNode[];
};

type AppotreeNote = {
  id: string;
  parent: string | null;
  title: string;
  html: string;
};
type SealedBackup = { version: 2; salt: string; iv: string; content: string };

export class PasswordNeededError extends Error {}

function bytes(base64: string) {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

/** Appotree's own scheme: PBKDF2-SHA-256 (600,000) and AES-256-GCM. */
async function unseal(data: SealedBackup, password: string) {
  const salt = bytes(data.salt);
  const iv = bytes(data.iv);
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    bytes(data.content)
  );
  return JSON.parse(new TextDecoder().decode(plain));
}

/** Keeps formatting but drops anything that could run code. */
export function cleanHtml(html: string) {
  const doc = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    "text/html"
  );
  doc
    .querySelectorAll("script,style,iframe,object,embed,link,meta,form")
    .forEach((el) => el.remove());
  doc.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const value = attr.value.trim().toLowerCase();
      if (
        attr.name.startsWith("on") ||
        ((attr.name === "href" || attr.name === "src") &&
          value.startsWith("javascript:"))
      )
        el.removeAttribute(attr.name);
    }
  });
  return doc.body.innerHTML || "<p></p>";
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function textToHtml(text: string) {
  const lines = text.split(/\r?\n/);
  return (
    lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("") || "<p></p>"
  );
}

function fromAppotreeNotes(notes: AppotreeNote[]): ImportedNode[] {
  if (!Array.isArray(notes)) throw new Error("Not an Appotree backup.");
  const byParent = new Map<string | null, AppotreeNote[]>();
  const ids = new Set(notes.map((n) => n.id));
  for (const note of notes) {
    if (typeof note?.id !== "string" || typeof note.title !== "string")
      throw new Error("Not an Appotree backup.");
    // A parent that is missing makes the note a top-level one.
    const parent = note.parent && ids.has(note.parent) ? note.parent : null;
    byParent.set(parent, [...(byParent.get(parent) || []), note]);
  }
  const seen = new Set<string>();
  const build = (parent: string | null): ImportedNode[] =>
    (byParent.get(parent) || [])
      .filter((n) => !seen.has(n.id) && seen.add(n.id))
      .map((n) => ({
        title: n.title.trim(),
        html: cleanHtml(typeof n.html === "string" ? n.html : ""),
        children: build(n.id)
      }));
  return build(null);
}

export function parseOpml(xml: string): ImportedNode[] {
  if (/<!DOCTYPE/i.test(xml))
    throw new Error("OPML with a DTD is not supported.");
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const body = Array.from(doc.documentElement.children).find(
    (c) => c.localName === "body"
  );
  if (
    doc.documentElement.localName !== "opml" ||
    !body ||
    doc.querySelector("parsererror")
  )
    throw new Error("This file is not a valid OPML outline.");
  const build = (el: Element): ImportedNode[] =>
    Array.from(el.children)
      .filter((c) => c.localName === "outline")
      .map((c) => ({
        title: (c.getAttribute("text") || c.getAttribute("title") || "").trim(),
        html: textToHtml(c.getAttribute("_note") || ""),
        children: build(c)
      }));
  return build(body);
}

/**
 * Reads an Appotree JSON backup or an OPML file. Asks for the password
 * (through `askPassword`) when the backup is protected.
 */
export async function readAppotreeFile(
  name: string,
  text: string,
  askPassword: () => Promise<string | undefined>
): Promise<ImportedNode[]> {
  const trimmed = text.trim();
  if (trimmed.startsWith("<")) return parseOpml(trimmed);
  let data = JSON.parse(trimmed);
  if (data?.version === 2 && typeof data.content === "string") {
    const password = await askPassword();
    if (!password) throw new PasswordNeededError("A password is needed.");
    try {
      data = await unseal(data as SealedBackup, password);
    } catch {
      throw new Error("Wrong password, or the file is damaged.");
    }
  }
  if (data?.version !== 1 || !Array.isArray(data.notes))
    throw new Error(`${name} is not an Appotree backup.`);
  return fromAppotreeNotes(data.notes);
}

export function countNodes(nodes: ImportedNode[]): number {
  return nodes.reduce((sum, n) => sum + 1 + countNodes(n.children), 0);
}

/**
 * Puts the imported outline into a new top-level folder, keeping its order
 * and nesting. Returns the folder's id.
 */
export async function importNodes(nodes: ImportedNode[], folderTitle: string) {
  const folderId = await createFolderIn({ type: "root" }, folderTitle);
  let clock = Date.now();
  async function add(list: ImportedNode[], parent: TreeParent) {
    for (const node of list) {
      const id = await db.notes.add({
        title: node.title || "—",
        dateCreated: clock++,
        content: { type: "tiptap", data: node.html || "<p></p>" }
      });
      if (!id) continue;
      if (parent.type !== "root")
        await db.relations.add(
          { type: parent.type, id: parent.id },
          { type: "note", id }
        );
      await add(node.children, { type: "note", id });
    }
  }
  await add(nodes, { type: "notebook", id: folderId });
  await refreshStores();
  return folderId;
}

function xmlAttribute(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "&#10;");
}

async function plainText(noteId: string) {
  const content = await db.content.findByNoteId(noteId);
  if (!content || content.locked || typeof content.data !== "string") return "";
  const doc = new DOMParser().parseFromString(content.data, "text/html");
  doc
    .querySelectorAll("p,div,li,h1,h2,h3,h4,h5,h6,blockquote,pre,br")
    .forEach((el) => el.after("\n"));
  return (doc.body.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
}

/** The whole tree (folders, notes, sub-notes) as an OPML 2.0 outline. */
export async function exportTreeAsOpml(title: string) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<opml version="2.0"><head><title>${xmlAttribute(
      title
    )}</title></head><body>`
  ];
  async function walk(parent: TreeParent, depth: number) {
    for (const entry of await getTreeChildren(parent)) {
      const textId = entry.type === "note" ? entry.item.id : entry.coverId;
      const body = (await db.notes.note(textId)) ? await plainText(textId) : "";
      const attrs =
        ` text="${xmlAttribute(entry.item.title || "")}"` +
        (body ? ` _note="${xmlAttribute(body)}"` : "");
      const indent = "  ".repeat(depth);
      if (!entry.hasChildren) {
        lines.push(`${indent}<outline${attrs}/>`);
        continue;
      }
      lines.push(`${indent}<outline${attrs}>`);
      await walk({ type: entry.type, id: entry.item.id }, depth + 1);
      lines.push(`${indent}</outline>`);
    }
  }
  await walk({ type: "root" }, 1);
  lines.push("</body></opml>");
  saveAs(
    new Blob([lines.join("\n") + "\n"], {
      type: "application/xml;charset=utf-8"
    }),
    `${title}.opml`
  );
}
