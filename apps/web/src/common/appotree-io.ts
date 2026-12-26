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

import { checkFolderLevel, checkImportedFolders } from "./folder-depth";
import { db } from "./db";
import type { Database } from "@notesnook/core";
import {
  TreeParent,
  folderCoverId,
  TreeEntry,
  getTreeChildren,
  refreshStores
} from "./note-tree";

export type ImportedNode = {
  folder?: boolean;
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
// L'estensione .appo identifica questa busta cifrata. Il contenuto decifrato
// è OPML 2.0, leggibile anche come .opml quando viene esportato in chiaro.
type SealedBackup = { version: 2; salt: string; iv: string; content: string };

export class PasswordNeededError extends Error {}

function bytes(base64: string) {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

/** Appotree's own scheme: PBKDF2-SHA-256 (600,000) and AES-256-GCM. */
async function backupKey(password: string, salt: Uint8Array<ArrayBuffer>) {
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
    ["encrypt", "decrypt"]
  );
  return key;
}
async function unseal(data: SealedBackup, password: string) {
  const key = await backupKey(password, bytes(data.salt));
  const iv = bytes(data.iv);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    bytes(data.content)
  );
  const text = new TextDecoder().decode(plain).trim();
  return text.startsWith("<") ? text : JSON.parse(text);
}

/** Keeps formatting but drops anything that could run code. */
export function cleanHtml(html: string) {
  const doc = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    "text/html"
  );
  doc
    .querySelectorAll(
      "script,style,iframe,object,embed,link,meta,form,svg,math,base,template,video,audio,img,source"
    )
    .forEach((el) => el.remove());
  doc.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const value = attr.value.trim().toLowerCase();
      if (
        ![
          "href",
          "colspan",
          "rowspan",
          "start",
          "checked",
          "data-type",
          "data-checked",
          "class"
        ].includes(attr.name) ||
        (attr.name === "href" && !/^(https?:|mailto:|#)/.test(value)) ||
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

function readOpml(xml: string): { nodes: ImportedNode[]; title?: string } {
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
        folder: c.getAttribute("_kind") === "folder",
        html: c.hasAttribute("_html")
          ? cleanHtml(c.getAttribute("_html")!)
          : textToHtml(c.getAttribute("_note") || ""),
        children: build(c)
      }));
  const title = Array.from(doc.documentElement.children).find(
    (c) => c.localName === "head"
  );
  return {
    nodes: build(body),
    title:
      Array.from(title?.children || [])
        .find((c) => c.localName === "title")
        ?.textContent?.trim() || undefined
  };
}

export function parseOpml(xml: string): ImportedNode[] {
  return readOpml(xml).nodes;
}

/**
 * Reads an Appotree JSON backup or an OPML file. Asks for the password
 * (through `askPassword`) when the backup is protected.
 */
export async function readAppotreeFile(
  name: string,
  text: string,
  askPassword: () => Promise<string | undefined>
): Promise<{ nodes: ImportedNode[]; title?: string }> {
  const trimmed = text.trim();
  if (trimmed.startsWith("<")) return readOpml(trimmed);
  let data = JSON.parse(trimmed);
  if (data?.version === 2 && typeof data.content === "string") {
    const password = await askPassword();
    if (!password) throw new PasswordNeededError("A password is needed.");
    try {
      data = await unseal(data as SealedBackup, password);
    } catch {
      throw new Error("Password errata o file danneggiato.");
    }
  }
  if (typeof data === "string") return readOpml(data);
  if (data?.version !== 1 || !Array.isArray(data.notes))
    throw new Error(`${name} is not an Appotree backup.`);
  return {
    nodes: fromAppotreeNotes(data.notes),
    title: typeof data.title === "string" ? data.title : undefined
  };
}

export function countNodes(nodes: ImportedNode[]): number {
  return nodes.reduce((sum, n) => sum + 1 + countNodes(n.children), 0);
}

/** Restore the outline while preserving folders, note hierarchy and covers. */
async function writeNodes(
  tx: Database,
  nodes: ImportedNode[],
  parent: TreeParent
) {
  let clock = Date.now();
  async function add(list: ImportedNode[], parent: TreeParent) {
    for (const node of list) {
      if (node.folder && parent.type !== "note") {
        const id = await tx.notebooks.add({ title: node.title || "—" });
        if (!id) throw Error("Impossibile creare la cartella.");
        if (parent.type === "notebook")
          await tx.relations.add(
            { type: "notebook", id: parent.id },
            { type: "notebook", id }
          );
        if (node.html && node.html !== "<p></p>") {
          const cover = await folderCoverId(id);
          await tx.notes.add({
            id: cover,
            title: node.title,
            content: { type: "tiptap", data: node.html }
          });
          await tx.relations.add(
            { type: "notebook", id },
            { type: "note", id: cover }
          );
        }
        await add(node.children, { type: "notebook", id });
        continue;
      }
      const id = await tx.notes.add({
        title: node.title || "—",
        dateCreated: clock++,
        content: { type: "tiptap", data: node.html || "<p></p>" }
      });
      if (!id) throw Error("Impossibile importare la nota.");
      if (parent.type !== "root")
        await tx.relations.add(
          { type: parent.type, id: parent.id },
          { type: "note", id }
        );
      await add(node.children, { type: "note", id });
    }
  }
  await add(nodes, parent);
}

/** Import an outline into a folder of the current journal. */
export async function importNodes(
  nodes: ImportedNode[],
  folderTitle: string,
  target: TreeParent = { type: "root" }
) {
  if (!nodes.length) throw Error("Il file è vuoto.");
  const level = target.type === "notebook" ? (await db.notebooks.breadcrumbs(target.id)).length + 1 : 1;
  checkFolderLevel(level);
  checkImportedFolders(nodes, level);
  const folderId = await db.transaction(async (tx) => {
    const id = await tx.notebooks.add({ title: folderTitle });
    if (!id) throw Error("Impossibile creare la cartella.");
    if (target.type === "notebook")
      await tx.relations.add(
        { type: "notebook", id: target.id },
        { type: "notebook", id }
      );
    await writeNodes(tx, nodes, { type: "notebook", id });
    return id;
  });
  await refreshStores();
  return folderId;
}

/** Import into the new journal's root; the marker and all notes commit together. */
export async function restoreJournalNodes(name: string, nodes: ImportedNode[]) {
  await db.transaction(async (tx) => {
    if (await tx.kv().read("journalImportComplete")) return;
    if (!nodes.length) throw Error("Il file è vuoto.");
    await tx.kv().write("journalName", name);
    await writeNodes(tx, nodes, { type: "root" });
    await tx.kv().write("journalImportComplete", true);
    await tx.kv().write("journalInitialNoteId", null);
  });
  await refreshStores();
}

function xmlAttribute(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\t/g, "&#9;")
    .replace(/\r/g, "&#13;")
    .replace(/\n/g, "&#10;");
}

function plainText(content: { data: string }) {
  const doc = new DOMParser().parseFromString(content.data, "text/html");
  doc
    .querySelectorAll("p,div,li,h1,h2,h3,h4,h5,h6,blockquote,pre,br")
    .forEach((el) => el.after("\n"));
  return (doc.body.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
}

/** The whole tree (folders, notes, sub-notes) as an OPML 2.0 outline. */
export async function buildOpml(title: string, selected?: TreeEntry) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<opml version="2.0"><head><title>${xmlAttribute(
      title
    )}</title></head><body>`
  ];
  async function walk(parent: TreeParent, depth: number) {
    for (const entry of depth === 1 && selected
      ? [selected]
      : await getTreeChildren(parent)) {
      const textId = entry.type === "note" ? entry.item.id : entry.coverId;
      let html = "";
      if (entry.type === "note" || (await db.notes.note(textId))) {
        const content = await db.content.findByNoteId(textId);
        if (!content || content.locked || typeof content.data !== "string")
          throw Error(
            "Sblocca le note e verifica che siano disponibili prima di esportare."
          );
        html = content.data;
      }
      const body = html ? plainText({ data: html }) : "";
      const attrs =
        ` text="${xmlAttribute(entry.item.title || "")}"` +
        (entry.type === "notebook" ? ' _kind="folder"' : "") +
        (html ? ' _html="' + xmlAttribute(html) + '"' : "") +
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
  const xml = lines.join("\n") + "\n";
  if (lines.length <= 3) throw Error("Nessuna nota o cartella da esportare.");
  if (
    new DOMParser()
      .parseFromString(xml, "application/xml")
      .querySelector("parsererror")
  )
    throw Error("Contenuto non compatibile con OPML.");
  return xml;
}
function encode(data: Uint8Array) {
  let raw = "";
  for (let i = 0; i < data.length; i += 8192)
    raw += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(raw);
}
export async function sealOpml(xml: string, password: string) {
  // Salt e IV nuovi per ogni esportazione. La password resta sul dispositivo
  // e non viene inserita nella busta o inviata al server.
  if (password.length < 12)
    throw Error("Scegli una password di almeno 12 caratteri.");
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await backupKey(password, salt);
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(xml)
  );
  return JSON.stringify({
    version: 2,
    salt: encode(salt),
    iv: encode(iv),
    content: encode(new Uint8Array(cipher))
  });
}
export async function backupFile(
  title: string,
  selected?: TreeEntry,
  password?: string
) {
  const xml = await buildOpml(title, selected);
  const encrypted = password !== undefined;
  const data = encrypted ? await sealOpml(xml, password) : xml;
  const name =
    title.replace(/[^\p{L}\p{N}_. -]/gu, "_").slice(0, 80) || "Quaderni";
  return new File(
    [data],
    name +
      "-" +
      new Date().toISOString().slice(0, 10) +
      (encrypted ? ".appo" : ".opml"),
    {
      type: encrypted
        ? "application/octet-stream"
        : "application/xml;charset=utf-8"
    }
  );
}
