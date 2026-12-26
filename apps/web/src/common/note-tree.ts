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
 * Appotree-style outline: one tree with folders (notebooks) and notes, where
 * every note can also hold sub-notes.
 *
 * A sub-note is stored as an ordinary relation from the parent note to the
 * child note, so it is encrypted and synced like every other relation and
 * needs no schema change. A note has one place in the tree: either a parent
 * note, or folders, or the top level. Moving it through the tree keeps that
 * rule. Children are listed in the order they were created.
 */

import { checkFolderLevel, checkFolderMove } from "./folder-depth";
import { Note, Notebook } from "@notesnook/core";
import { db } from "./db";
import { useStore as useNoteStore } from "../stores/note-store";
import { useStore as useNotebookStore } from "../stores/notebook-store";

export type TreeItemType = "notebook" | "note";
export type TreeEntry =
  | {
      type: "notebook";
      item: Notebook;
      hasChildren: boolean;
      count: number;
      /** Id of the note that holds the folder's own text. */
      coverId: string;
    }
  | { type: "note"; item: Note; hasChildren: boolean; count: number };
export type TreeParent = { type: "root" } | { type: TreeItemType; id: string };

const ROOT: TreeParent = { type: "root" };

/**
 * Every folder has its own text, as every Appotree node does. It lives in a
 * "cover" note inside the folder, hidden from the tree. Its id is derived
 * from the folder's id, so every device finds the same note.
 */
const coverIds = new Map<string, string>();
export async function folderCoverId(notebookId: string) {
  const cached = coverIds.get(notebookId);
  if (cached) return cached;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`appo-folder-note:${notebookId}`)
  );
  const id = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 24);
  coverIds.set(notebookId, id);
  return id;
}

async function allCoverIds() {
  const rows = (await db
    .sql()
    .selectFrom("notebooks")
    .select("id")
    .execute()) as { id: string }[];
  return new Set(await Promise.all(rows.map((r) => folderCoverId(r.id))));
}

/** The folder's own note, created the first time it is opened. */
export async function openFolderCover(notebook: Notebook) {
  const id = await folderCoverId(notebook.id);
  const existing = await db.notes.note(id);
  if (!existing) {
    await db.notes.add({
      id,
      title: notebook.title,
      content: { type: "tiptap", data: "<p></p>" }
    });
    await db.relations.add(
      { type: "notebook", id: notebook.id },
      { type: "note", id }
    );
  } else if (existing.title !== notebook.title) {
    await db.notes.add({ id, title: notebook.title });
  }
  return id;
}

function notDeleted(eb: any, table: string) {
  return eb.and([
    eb.or([
      eb(`${table}.deleted`, "is", null),
      eb(`${table}.deleted`, "==", 0)
    ]),
    eb.or([
      eb(`${table}.dateDeleted`, "is", null),
      eb(`${table}.dateDeleted`, "==", 0)
    ])
  ]);
}

function liveRelation(eb: any) {
  return eb.or([
    eb("relations.deleted", "is", null),
    eb("relations.deleted", "==", 0)
  ]);
}

/** Ids of active notes linked from `fromIds` (notebooks or notes). */
async function childNoteRows(fromType: TreeItemType, fromIds: string[]) {
  if (fromIds.length === 0) return [];
  return (await db
    .sql()
    .selectFrom("relations")
    .innerJoin("notes", "notes.id", "relations.toId")
    .where("relations.fromType", "==", fromType)
    .where("relations.toType", "==", "note")
    .where("relations.fromId", "in", fromIds)
    .where((eb: any) => liveRelation(eb))
    .where((eb: any) => notDeleted(eb, "notes"))
    .where((eb: any) =>
      eb.or([eb("notes.archived", "is", null), eb("notes.archived", "==", 0)])
    )
    .select(["relations.fromId as fromId", "notes.id as id"])
    .execute()) as { fromId: string; id: string }[];
}

async function childNotebookRows(fromIds: string[]) {
  if (fromIds.length === 0) return [];
  return (await db
    .sql()
    .selectFrom("relations")
    .innerJoin("notebooks", "notebooks.id", "relations.toId")
    .where("relations.fromType", "==", "notebook")
    .where("relations.toType", "==", "notebook")
    .where("relations.fromId", "in", fromIds)
    .where((eb: any) => liveRelation(eb))
    .where((eb: any) => notDeleted(eb, "notebooks"))
    .select(["relations.fromId as fromId", "notebooks.id as id"])
    .execute()) as { fromId: string; id: string }[];
}

/**
 * Notes that sit at the top level: in no active folder and under no active
 * note. A sub-note whose parent is in the trash shows up here too, so it
 * never disappears from the tree.
 */
async function rootNoteIds() {
  const rows = (await db
    .sql()
    .selectFrom("notes")
    .where((eb: any) => notDeleted(eb, "notes"))
    .where((eb: any) =>
      eb.or([eb("notes.archived", "is", null), eb("notes.archived", "==", 0)])
    )
    .where((eb: any) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom("relations")
            .leftJoin("notes as parent", (join: any) =>
              join
                .onRef("parent.id", "=", "relations.fromId")
                .on("relations.fromType", "==", "note")
            )
            .leftJoin("notebooks as folder", (join: any) =>
              join
                .onRef("folder.id", "=", "relations.fromId")
                .on("relations.fromType", "==", "notebook")
            )
            .select("relations.id")
            .whereRef("relations.toId", "==", "notes.id")
            .where("relations.toType", "==", "note")
            .where((eb: any) => liveRelation(eb))
            .where((eb: any) =>
              eb.or([
                eb.and([
                  eb("relations.fromType", "==", "note"),
                  notDeleted(eb, "parent"),
                  eb("parent.id", "is not", null)
                ]),
                eb.and([
                  eb("relations.fromType", "==", "notebook"),
                  notDeleted(eb, "folder"),
                  eb("folder.id", "is not", null)
                ])
              ])
            )
        )
      )
    )
    .select("notes.id as id")
    .execute()) as { id: string }[];
  return rows.map((r) => r.id);
}

function byCreation<T extends { dateCreated: number }>(a: T, b: T) {
  return a.dateCreated - b.dateCreated;
}

async function withChildInfo(
  notebooks: Notebook[],
  notes: Note[]
): Promise<TreeEntry[]> {
  const nbIds = notebooks.map((n) => n.id);
  const noteIds = notes.map((n) => n.id);
  const [nbNotes, nbSubs, noteSubs] = await Promise.all([
    childNoteRows("notebook", nbIds),
    childNotebookRows(nbIds),
    childNoteRows("note", noteIds)
  ]);
  const count = (rows: { fromId: string }[], id: string) =>
    rows.filter((r) => r.fromId === id).length;
  const covers = await Promise.all(notebooks.map((n) => folderCoverId(n.id)));
  const notesIn = (notebookId: string, coverId: string) =>
    nbNotes.filter((r) => r.fromId === notebookId && r.id !== coverId).length;

  return [
    ...notebooks.sort(byCreation).map((item) => {
      const coverId = covers[notebooks.indexOf(item)];
      const notesInside = notesIn(item.id, coverId);
      return {
        type: "notebook" as const,
        item,
        coverId,
        count: notesInside,
        hasChildren: notesInside + count(nbSubs, item.id) > 0
      };
    }),
    ...notes.sort(byCreation).map((item) => {
      const subs = count(noteSubs, item.id);
      return {
        type: "note" as const,
        item,
        count: subs,
        hasChildren: subs > 0
      };
    })
  ];
}

export async function getTreeChildren(parent: TreeParent) {
  if (parent.type === "root") {
    const roots = await db.notebooks.roots.items();
    const covers = await allCoverIds();
    const notes = await db.notes.all.items(
      (await rootNoteIds()).filter((id) => !covers.has(id))
    );
    return withChildInfo(roots, notes);
  }

  if (parent.type === "notebook") {
    const [subs, notes, coverId] = await Promise.all([
      childNotebookRows([parent.id]),
      childNoteRows("notebook", [parent.id]),
      folderCoverId(parent.id)
    ]);
    return withChildInfo(
      await db.notebooks.all.items(subs.map((s) => s.id)),
      await db.notes.all.items(
        notes.map((n) => n.id).filter((id) => id !== coverId)
      )
    );
  }

  const subs = await childNoteRows("note", [parent.id]);
  return withChildInfo([], await db.notes.all.items(subs.map((s) => s.id)));
}

/** Where a note sits now: its parent note, or its folders. */
export async function getParent(type: TreeItemType, id: string) {
  if (type === "notebook") {
    const parentId = await db.notebooks.parentId(id);
    return parentId ? { type: "notebook" as const, id: parentId } : ROOT;
  }
  const parents = await db.relations
    .to({ type: "note", id }, ["note", "notebook"])
    .get();
  const parentNote = parents.find((p) => p.fromType === "note");
  if (parentNote) return { type: "note" as const, id: parentNote.fromId };
  const folder = parents.find((p) => p.fromType === "notebook");
  if (folder) return { type: "notebook" as const, id: folder.fromId };
  return ROOT;
}

/** All notes below a note, at any depth. */
export async function getDescendantNoteIds(noteId: string) {
  const found = new Set<string>();
  let level = [noteId];
  while (level.length > 0) {
    const rows = await childNoteRows("note", level);
    level = rows.map((r) => r.id).filter((id) => !found.has(id));
    level.forEach((id) => found.add(id));
  }
  return [...found];
}

async function isNotebookInside(notebookId: string, ancestorId: string) {
  const crumbs = await db.notebooks.breadcrumbs(notebookId);
  return crumbs.some((c) => c.id === ancestorId);
}

/** True if `target` is the item itself or lies somewhere below it. */
export async function isInside(
  item: { type: TreeItemType; id: string },
  target: TreeParent
): Promise<boolean> {
  if (target.type === "root") return false;
  if (target.type === item.type && target.id === item.id) return true;
  if (item.type === "note") {
    if (target.type !== "note") return false;
    return (await getDescendantNoteIds(item.id)).includes(target.id);
  }
  // item is a folder
  if (target.type === "notebook") return isNotebookInside(target.id, item.id);
  let parent = await getParent("note", target.id);
  const seen = new Set<string>();
  while (parent.type === "note" && !seen.has(parent.id)) {
    seen.add(parent.id);
    parent = await getParent("note", parent.id);
  }
  if (parent.type === "notebook")
    return (
      parent.id === item.id || (await isNotebookInside(parent.id, item.id))
    );
  return false;
}

/**
 * Moves a note or folder under `target`. Folders can only go inside folders
 * or to the top level. Returns false when the move is not allowed.
 */
export async function moveInTree(
  item: { type: TreeItemType; id: string },
  target: TreeParent
) {
  if (item.type === "notebook" && target.type === "note") return false;
  if (await isInside(item, target)) return false;

  if (item.type === "note") {
    await db.relations
      .to({ type: "note", id: item.id }, ["note", "notebook"])
      .unlink();
    if (target.type !== "root")
      await db.relations.add(
        { type: target.type, id: target.id },
        { type: "note", id: item.id }
      );
  } else {
    if (target.type === "notebook")
      await checkFolderMove((await db.notebooks.breadcrumbs(target.id)).length, item.id, childNotebookRows);
    await db.relations
      .to({ type: "notebook", id: item.id }, "notebook")
      .unlink();
    if (target.type === "notebook")
      await db.relations.add(
        { type: "notebook", id: target.id },
        { type: "notebook", id: item.id }
      );
  }
  await refreshStores();
  return true;
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function createNoteIn(
  parent: TreeParent,
  title: string,
  options: { text?: string; dateCreated?: number; refresh?: boolean } = {}
) {
  const id = await db.notes.add({
    title,
    dateCreated: options.dateCreated,
    content: {
      type: "tiptap",
      data: options.text ? `<p>${escapeHtml(options.text)}</p>` : "<p></p>"
    }
  });
  if (!id) throw new Error("Could not create the note.");
  if (parent.type !== "root")
    await db.relations.add(
      { type: parent.type, id: parent.id },
      { type: "note", id }
    );
  if (options.refresh !== false) await refreshStores();
  return id;
}

export type AppoTemplateNode = {
  title: string;
  text: string;
  children?: AppoTemplateNode[];
};

/**
 * Builds an APPO project (method by Marco Costanzo, as in Appotree): one
 * note for the project with Aspiration, Problem, Project (with Actions and
 * Deadlines), Opportunity and a progress journal below it. Each note starts
 * with the question it should answer. Returns the project note's id.
 */
export async function createAppoProject(
  parent: TreeParent,
  title: string,
  template: AppoTemplateNode
) {
  // Distinct creation times keep the sections in the method's order.
  let clock = Date.now();
  async function build(node: AppoTemplateNode, under: TreeParent) {
    const id = await createNoteIn(under, node.title, {
      text: node.text,
      dateCreated: clock++,
      refresh: false
    });
    for (const child of node.children || [])
      await build(child, { type: "note", id });
    return id;
  }
  const id = await build({ ...template, title }, parent);
  await refreshStores();
  return id;
}

export async function createFolderIn(parent: TreeParent, title: string) {
  if (parent.type === "note") parent = await getParent("note", parent.id);
  if (parent.type === "notebook") checkFolderLevel((await db.notebooks.breadcrumbs(parent.id)).length + 1);
  const id = await db.notebooks.add({ title });
  if (!id) throw new Error("Could not create the folder.");
  if (parent.type === "notebook")
    await db.relations.add(
      { type: "notebook", id: parent.id },
      { type: "notebook", id }
    );
  await refreshStores();
  return id;
}

/** Moves a note and every sub-note below it to the trash. */
export async function trashNoteBranch(noteId: string) {
  const ids = [noteId, ...(await getDescendantNoteIds(noteId))];
  await useNoteStore.getState().delete(...ids);
  return ids.length;
}

/** Names of the folders and notes above an item, top first. */
export async function getTreePath(type: TreeItemType, id: string) {
  const path: { type: TreeItemType; id: string; title: string }[] = [];
  const seen = new Set<string>([id]);
  let parent = await getParent(type, id);
  while (parent.type !== "root" && !seen.has(parent.id)) {
    seen.add(parent.id);
    const item =
      parent.type === "note"
        ? await db.notes.note(parent.id)
        : await db.notebooks.notebook(parent.id);
    if (!item) break;
    path.unshift({ type: parent.type, id: parent.id, title: item.title });
    parent = await getParent(parent.type, parent.id);
  }
  return path;
}

export async function refreshStores() {
  await Promise.all([
    useNoteStore.getState().refresh(),
    useNotebookStore.getState().refresh()
  ]);
}
