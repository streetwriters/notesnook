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

import { getId } from "../utils/id.js";
import { getContentFromData } from "../content-types/index.js";
import { NEWLINE_STRIP_REGEX, formatTitle } from "../utils/title-format.js";
import { clone } from "../utils/clone.js";
import { EMPTY_CONTENT, PreparedContent } from "./content.js";
import { buildFromTemplate } from "../utils/templates/index.js";
import {
  Note,
  TrashOrItem,
  isTrashItem,
  isDeleted,
  NoteContent
} from "../types.js";
import Database from "../api/index.js";
import { ICollection } from "./collection.js";
import { SQLCollection } from "../database/sql-collection.js";
import { isFalse } from "../database/index.js";
import { logger } from "../logger.js";
import { addItems, deleteItems } from "../utils/array.js";
import { sql } from "@streetwriters/kysely";

export type ExportOptions = {
  format: "html" | "md" | "txt" | "md-frontmatter";
  contentItem?: NoteContent<false>;
  rawContent?: string;
  disableTemplate?: boolean;
  embedMedia?: boolean;
};

export class Notes implements ICollection {
  name = "notes";
  cache: { archived: string[] } = { archived: [] };
  /**
   * @internal
   */
  collection: SQLCollection<"notes", TrashOrItem<Note>>;
  constructor(private readonly db: Database) {
    this.collection = new SQLCollection(
      db.sql,
      "notes",
      db.eventManager,
      db.sanitizer
    );
  }

  async init() {
    await this.collection.init();
    await this.buildCache();
  }

  async buildCache() {
    this.cache.archived = [];
    const archived = await this.archived.ids();
    this.cache.archived = archived;
  }

  async add(
    item: Partial<Note & { content: NoteContent<false>; sessionId: string }>
  ): Promise<string> {
    if (item.remote)
      throw new Error("Please use db.notes.merge to merge remote notes.");

    const id = item.id || getId();
    const isUpdating = item.id && (await this.exists(item.id));

    if (!isUpdating && !item.content && !item.contentId && !item.title)
      throw new Error("Note must have a title or content.");

    let preparedContent:
      | {
          headline: string;
          headlineTitle: string;
          dateEdited: number;
          content: PreparedContent;
        }
      | undefined;
    if (item.content && item.content.data && item.content.type) {
      logger.debug("saving content", { id });
      const { type, data } = item.content;

      const content = await getContentFromData(type, data);
      if (!content) throw new Error("Invalid content type.");

      const dateEdited = Date.now();
      preparedContent = {
        headline: content.toHeadline(),
        headlineTitle: content.toTitle(),
        dateEdited,
        content: await this.db.content.prepare({
          noteId: id,
          sessionId: item.sessionId,
          id: item.contentId,
          dateEdited,
          type,
          data,
          ...(item.localOnly !== undefined ? { localOnly: item.localOnly } : {})
        })
      };
    }

    await this.db.transaction(async (tx) => {
      let contentId = item.contentId;
      let dateEdited = preparedContent?.dateEdited || item.dateEdited;
      const headline = preparedContent?.headline ?? item.headline;
      const headlineTitle = preparedContent?.headlineTitle || "";

      if (preparedContent) {
        contentId = await tx.content.addPrepared(preparedContent.content);
      } else if (contentId && item.localOnly !== undefined) {
        await tx.content.add({
          id: contentId,
          localOnly: !!item.localOnly
        });
      }

      if (typeof item.title !== "undefined") {
        item.title = item.title.replace(NEWLINE_STRIP_REGEX, " ");
        dateEdited = Date.now();
      }

      if (!isUpdating || item.title === "") {
        item.isGeneratedTitle = !Boolean(item.title);
        const titleFormat = this.db.settings.getTitleFormat();
        item.title =
          item.title ||
          formatTitle(
            titleFormat,
            this.db.settings.getDateFormat(),
            this.db.settings.getTimeFormat(),
            this.db.settings.getDayFormat(),
            headlineTitle,
            titleFormat.includes("$count$") ? await tx.notes.all.count() : 0
          );
      }

      const currentNoteTitleFields = await tx
        .sql()
        .selectFrom("notes")
        .select(["isGeneratedTitle", "title", "dateCreated"])
        .where("id", "=", id)
        .executeTakeFirst();
      if (isUpdating) {
        const didUserEditTitle = Boolean(item.title);
        item.isGeneratedTitle =
          Boolean(currentNoteTitleFields?.isGeneratedTitle) &&
          !didUserEditTitle;
        const titleFormat = this.db.settings.getTitleFormat();
        if (
          item.isGeneratedTitle &&
          titleFormat.includes("$headline$") &&
          headlineTitle &&
          currentNoteTitleFields?.title !== headlineTitle
        ) {
          item.title = formatTitle(
            titleFormat,
            this.db.settings.getDateFormat(),
            this.db.settings.getTimeFormat(),
            this.db.settings.getDayFormat(),
            headlineTitle,
            // the note itself is already counted
            titleFormat.includes("$count$")
              ? Math.max(0, (await tx.notes.all.count()) - 1)
              : 0,
            currentNoteTitleFields?.dateCreated || Date.now()
          );
        } else if (item.title === "")
          item.title = currentNoteTitleFields?.title || "Untitled";
      }

      if (isUpdating) {
        await tx.notes.collection.update([id], {
          title: item.title,
          headline: headline,
          contentId,

          pinned: item.pinned,
          favorite: item.favorite,
          localOnly: item.localOnly,
          conflicted: item.conflicted,
          readonly: item.readonly,
          archived: item.archived,

          dateCreated: item.dateCreated,
          dateEdited: item.dateEdited || dateEdited,

          isGeneratedTitle: item.isGeneratedTitle
        });
      } else {
        await tx.notes.collection.upsert({
          id,
          type: "note",
          contentId,

          title: item.title,
          headline: headline,

          pinned: item.pinned,
          favorite: item.favorite,
          localOnly: item.localOnly,
          conflicted: item.conflicted,
          readonly: item.readonly,
          archived: item.archived,

          dateCreated: item.dateCreated || Date.now(),
          dateEdited: item.dateEdited || dateEdited || Date.now(),

          isGeneratedTitle: item.isGeneratedTitle
        });
      }

      if (item.sessionId && typeof item.title === "string") {
        await tx.noteHistory.add(item.sessionId, {
          title: item.title,
          noteId: id
        });
      }
    });
    return id;
  }

  async note(id: string) {
    const note = await this.collection.get(id);
    if (!note || isTrashItem(note) || isDeleted(note)) return;
    return note;
  }

  async trashed(id: string) {
    const note = await this.collection.get(id);
    if (note && (!isTrashItem(note) || isDeleted(note))) return;
    return note;
  }

  async tags(id: string) {
    return this.db.relations
      .to({ id, type: "note" }, "tag")
      .selector.items(undefined, {
        sortBy: "dateCreated",
        sortDirection: "asc"
      });
  }

  // note(idOrNote: string | Note) {
  //   if (!idOrNote) return;
  //   const note =
  //     typeof idOrNote === "object" ? idOrNote : this.collection.get(idOrNote);
  //   if (!note || isTrashItem(note)) return;
  //   return createNoteModel(note, this.db);
  // }

  // get raw() {
  //   return this.collection.raw();
  // }

  get all() {
    return this.collection.createFilter<Note>(
      (qb) =>
        qb
          .where(isFalse("dateDeleted"))
          .where(isFalse("deleted"))
          .where(isFalse("archived")),
      this.db.options?.batchSize
    );
  }

  get exportable() {
    return this.collection.createFilter<Note>(
      (qb) => qb.where(isFalse("dateDeleted")).where(isFalse("deleted")),
      this.db.options?.batchSize
    );
  }

  // isTrashed(id: string) {
  //   return this.raw.find((item) => item.id === id && isTrashItem(item));
  // }

  // get trashed() {
  //   return this.raw.filter((item) =>
  //     isTrashItem(item)
  //   ) as BaseTrashItem<Note>[];
  // }

  get pinned() {
    return this.collection.createFilter<Note>(
      (qb) =>
        qb
          .where(isFalse("dateDeleted"))
          .where(isFalse("deleted"))
          .where(isFalse("archived"))
          .where("pinned", "==", true),
      this.db.options?.batchSize
    );
  }

  get conflicted() {
    return this.collection.createFilter<Note>(
      (qb) =>
        qb
          .where(isFalse("dateDeleted"))
          .where(isFalse("deleted"))
          .where("conflicted", "==", true),
      this.db.options?.batchSize
    );
  }

  get favorites() {
    return this.collection.createFilter<Note>(
      (qb) =>
        qb
          .where(isFalse("dateDeleted"))
          .where(isFalse("deleted"))
          .where(isFalse("archived"))
          .where("favorite", "==", true),
      this.db.options?.batchSize
    );
  }

  get archived() {
    return this.collection.createFilter<Note>(
      (qb) =>
        qb
          .where(isFalse("dateDeleted"))
          .where(isFalse("deleted"))
          .where("archived", "==", true),
      this.db.options?.batchSize
    );
  }

  exists(id: string) {
    return this.collection.exists(id);
  }

  moveToTrash(...ids: string[]) {
    return this._delete(true, ...ids);
  }

  remove(...ids: string[]) {
    return this._delete(false, ...ids);
  }

  pin(state: boolean, ...ids: string[]) {
    return this.collection.update(ids, { pinned: state });
  }
  favorite(state: boolean, ...ids: string[]) {
    return this.collection.update(ids, { favorite: state });
  }
  async archive(state: boolean, ...ids: string[]) {
    await this.db.transaction(async (tx) => {
      await tx.notes.collection.update(ids, { archived: state });
      tx.afterCommit(() => {
        if (state) addItems(this.cache.archived, ...ids);
        else deleteItems(this.cache.archived, ...ids);
      });
    });
  }

  async setExpiryDate(date: number | null, ...ids: string[]) {
    await this.collection.update(ids, {
      expiryDate: {
        dateModified: Date.now(),
        value: date
      }
    });
  }

  readonly(state: boolean, ...ids: string[]) {
    return this.collection.update(ids, { readonly: state });
  }
  async localOnly(state: boolean, ...ids: string[]) {
    await this.db.transaction(async (tx) => {
      await tx.notes.collection.update(ids, { localOnly: state });
      await tx.content.updateByNoteId({ localOnly: state }, ...ids);
    });
  }
  spellcheck(state: boolean, ...ids: string[]) {
    return this.collection.update(ids, { spellcheck: state });
  }

  async export(id: string, options: ExportOptions): Promise<false | string>;
  async export(note: Note, options: ExportOptions): Promise<false | string>;
  async export(noteOrId: Note | string, options: ExportOptions) {
    const note =
      typeof noteOrId === "string" ? await this.note(noteOrId) : noteOrId;
    if (!note) return false;

    const { format, rawContent } = options;

    const contentString =
      rawContent === undefined
        ? await (async () => {
            let contentItem = options.contentItem;
            if (!contentItem) {
              const rawContent = await this.db.content.findByNoteId(note.id);
              if (rawContent && rawContent.locked) return false;
              contentItem = rawContent || EMPTY_CONTENT(note.id);
            }

            const { data, type } =
              options?.embedMedia && format !== "txt"
                ? await this.db.content.downloadMedia(
                    `export-${note.id}`,
                    contentItem,
                    false
                  )
                : contentItem;
            const content = await getContentFromData(type, data);
            return format === "html"
              ? content.toHTML()
              : format === "md"
              ? content.toMD()
              : content.toTXT();
          })()
        : rawContent;
    if (contentString === false) return false;

    const tags = (await this.db.relations.to(note, "tag").resolve()).map(
      (tag) => tag.title
    );
    const color = (await this.db.relations.to(note, "color").resolve(1))[0]
      ?.title;

    return options?.disableTemplate
      ? contentString
      : buildFromTemplate(format, {
          ...note,
          tags,
          color,
          content: contentString
        });
  }

  async duplicate(...ids: string[]) {
    for (const id of ids) {
      const note = await this.note(id);
      if (!note) continue;

      const content = note.contentId
        ? await this.db.content.get(note.contentId)
        : undefined;
      const duplicateId = await this.db.notes.add({
        ...clone(note),
        id: undefined,
        pinned: false,
        isGeneratedTitle: false,
        contentId: undefined,
        title: note.title + " (Copy)",
        dateEdited: undefined,
        dateCreated: undefined,
        dateModified: undefined
      });

      const contentId = await this.db.content.add({
        ...clone(content),
        id: undefined,
        noteId: duplicateId,
        dateResolved: undefined,
        dateEdited: undefined,
        dateCreated: undefined,
        dateModified: undefined
      });

      await this.db.notes.add({ id: duplicateId, contentId });

      for (const relation of await this.db.relations.to(note).get()) {
        await this.db.relations.add(
          { type: relation.fromType, id: relation.fromId },
          {
            id: duplicateId,
            type: "note"
          }
        );
      }

      for (const relation of await this.db.relations.from(note).get()) {
        await this.db.relations.add(
          {
            id: duplicateId,
            type: "note"
          },
          { type: relation.toType, id: relation.toId }
        );
      }
    }
  }

  private async _delete(moveToTrash = true, ...ids: string[]) {
    if (ids.length <= 0) return;

    if (moveToTrash) {
      await this.db.trash.add("note", ids);
    } else {
      await this.db.transaction(async (tx) => {
        await tx.relations.unlinkOfType("note", ids);
        await tx.notes.collection.softDelete(ids);
        await tx.content.removeByNoteId(...ids);
        await tx.inboxItemsHistory.delete(ids);
      });
    }
  }

  async addToNotebook(notebookId: string, ...noteIds: string[]) {
    for (const noteId of noteIds) {
      await this.db.relations.add(
        { id: notebookId, type: "notebook" },
        { type: "note", id: noteId }
      );
    }
  }

  async removeFromNotebook(notebookId: string, ...noteIds: string[]) {
    await this.db.transaction(async (tx) => {
      for (const noteId of noteIds) {
        await tx.relations.unlink(
          { id: notebookId, type: "notebook" },
          { type: "note", id: noteId }
        );
      }
    });
  }

  async removeFromAllNotebooks(...noteIds: string[]) {
    await this.db.relations
      .to({ type: "note", ids: noteIds }, "notebook")
      .unlink();
  }

  async contentBlocks(id: string) {
    const content = await this.db.content.findByNoteId(id);
    if (!content || content.locked) return [];

    return (await getContentFromData(content.type, content.data)).extract(
      "blocks"
    ).blocks;
  }

  async contentBlocksWithLinks(id: string) {
    const content = await this.db.content.findByNoteId(id);
    if (!content || content.locked) return [];

    return (await getContentFromData(content.type, content.data)).extract(
      "blocksWithLink"
    ).blocks;
  }

  async internalLinks(id: string) {
    const content = await this.db.content.findByNoteId(id);
    if (!content || content.locked) return [];

    return (await getContentFromData(content.type, content.data)).extract(
      "internalLinks"
    ).internalLinks;
  }

  async deleteExpiredNotes() {
    const expiredItems = await this.db
      .sql()
      .selectFrom("notes")
      .where("type", "!=", "trash")
      .where(sql`expiryDate ->> '$.value'`, "<", Date.now())
      .select("id as noteId")
      .execute();

    if (!expiredItems.length) return;

    const toDelete = expiredItems
      .map((item) => item.noteId)
      .filter((item) => item != null);
    await this.db.trash.add("note", toDelete, "expired");
  }
}
