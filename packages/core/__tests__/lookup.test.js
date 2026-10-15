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

import {
  noteTest,
  TEST_NOTE,
  notebookTest,
  TEST_NOTEBOOK2,
  databaseTest
} from "./utils/index.ts";
import { test, expect, describe } from "vitest";

const content = {
  ...TEST_NOTE.content,
  data: "<p>hello i am a note of the world</p>"
};

//TODO
test("search notes", () =>
  noteTest({
    content: content
  }).then(async ({ db }) => {
    await db.notes.add(TEST_NOTE);
    await db.notes.add({
      content: { data: "<p>hb <b>kb</b> ch</p>", type: "tiptap" },
      title: "hello"
    });

    expect(await db.lookup.notes("note of the world").ids()).toHaveLength(1);
    expect(await db.lookup.notes("hb kb ch").ids()).toHaveLength(1);
  }));

test("search notes with unbalanced quotes", () =>
  noteTest({
    content: { type: "tiptap", data: `<p>he said "hello" to the world</p>` }
  }).then(async ({ db }) => {
    expect(await db.lookup.notes('"hello').ids()).toHaveLength(1);
    expect(await db.lookup.notes('hello"').ids()).toHaveLength(1);
    expect(await db.lookup.notes('said "hello').ids()).toHaveLength(1);
  }));

test("search notes with short terms in boolean queries", () =>
  databaseTest().then(async (db) => {
    const notes = {
      world: await db.notes.add({
        title: "first",
        content: { type: "tiptap", data: "<p>hello world</p>" }
      }),
      onyx: await db.notes.add({
        title: "second",
        content: { type: "tiptap", data: "<p>the onyx stone</p>" }
      }),
      helloOnyx: await db.notes.add({
        title: "third",
        content: { type: "tiptap", data: "<p>hello onyx</p>" }
      }),
      title: await db.notes.add({
        title: "yx in title",
        content: { type: "tiptap", data: "<p>nothing here</p>" }
      })
    };
    const search = async (query) => (await db.lookup.notes(query).ids()).sort();
    const ids = (...keys) => keys.map((key) => notes[key]).sort();

    expect(await search("yx")).toEqual(ids("onyx", "helloOnyx", "title"));
    expect(await search("yx OR world")).toEqual(
      ids("world", "onyx", "helloOnyx", "title")
    );
    expect(await search("yx hello")).toEqual(ids("helloOnyx"));
    expect(await search("hello NOT yx")).toEqual(ids("world"));
    expect(await search("yx NOT stone")).toEqual(ids("helloOnyx", "title"));
    expect(await search("hello yx OR stone")).toEqual(ids("onyx", "helloOnyx"));
  }));

test("search notes (remove diacritics)", () =>
  noteTest({
    content: {
      type: "tiptap",
      data: "<p>hello i am à la maison</p>"
    }
  }).then(async ({ db }) => {
    await db.notes.add(TEST_NOTE);
    let filtered = await db.lookup.notes("a la maison").ids();
    expect(filtered).toHaveLength(1);
  }));

test("search notes (remove html tags)", () =>
  noteTest({
    content: {
      type: "tiptap",
      data: "<p block-id='1'>hello this is a word</p>"
    }
  }).then(async ({ db }) => {
    await db.notes.add(TEST_NOTE);
    expect(await db.lookup.notes("block").ids()).toHaveLength(0);
    expect(await db.lookup.notes("hello").ids()).toHaveLength(2);
    expect(await db.lookup.notes("word").ids()).toHaveLength(1);
  }));

test("search notes with a locked note", () =>
  noteTest({
    content: content
  }).then(async ({ db }) => {
    const noteId = await db.notes.add(TEST_NOTE);
    await db.vault.create("password");
    await db.vault.add(noteId);
    expect(await db.lookup.notes("note of the world").ids()).toHaveLength(1);
    expect(await db.lookup.notes("format").ids()).toHaveLength(0);
  }));

test("search notes with an empty note", () =>
  noteTest({
    content: content
  }).then(async ({ db }) => {
    await db.notes.add({
      title: "world is a heavy tune",
      content: { type: "tiptap", data: "<p><br></p>" }
    });
    let filtered = await db.lookup.notes("heavy tune").ids();
    expect(filtered).toHaveLength(1);
  }));

test("search notebooks", () =>
  notebookTest().then(async ({ db }) => {
    await db.notebooks.add(TEST_NOTEBOOK2);
    let filtered = await db.lookup.notebooks("Description").ids();
    expect(filtered.length).toBeGreaterThan(0);
  }));

test("search should not return trashed notes", () =>
  databaseTest().then(async (db) => {
    const id = await db.notes.add({
      title: "world is a heavy tune"
    });
    await db.notes.moveToTrash(id);

    const filtered = await db.lookup.notes("heavy tune").ids();

    expect(filtered).toHaveLength(0);
  }));

test("search should return restored notes", () =>
  databaseTest().then(async (db) => {
    const id = await db.notes.add({
      title: "world is a heavy tune"
    });
    await db.notes.moveToTrash(id);
    await db.trash.restore(id);

    const filtered = await db.lookup.notes("heavy tune").ids();

    expect(filtered).toHaveLength(1);
  }));

test("search trash should not throw for a trashed note without a title", () =>
  databaseTest().then(async (db) => {
    const untitledId = await db.notes.add({ title: "will lose its title" });
    const titledId = await db.notes.add({ title: "world is a heavy tune" });
    await db.notes.moveToTrash(untitledId);
    await db.notes.moveToTrash(titledId);
    await db
      .sql()
      .updateTable("notes")
      .set({ title: null })
      .where("id", "=", untitledId)
      .execute();

    expect(await db.lookup.trash("heavy tune").ids()).toStrictEqual([titledId]);
  }));

test("search reminders", () =>
  databaseTest().then(async (db) => {
    await db.reminders.add({
      title: "remind me",
      description: "please do",
      date: Date.now()
    });

    const titleSearch = await db.lookup.reminders("remind me").ids();
    expect(titleSearch).toHaveLength(1);
    const descriptionSearch = await db.lookup.reminders("please do").ids();
    expect(descriptionSearch).toHaveLength(1);
  }));

describe("notesWithHighlighting", () => {
  test("search notes with nbsp in should decode html entities", () =>
    noteTest({
      title: "(with nbsp)",
      content: {
        type: "tiptap",
        data: "<p>hello&nbsp;i&nbsp;am&nbsp;a&nbsp;note</p>"
      }
    }).then(async ({ db }) => {
      const filtered = await db.lookup.notesWithHighlighting(
        "hello",
        db.notes.all
      );
      const item = await filtered.item(0);
      expect(item.item).toBeDefined();
      expect(item.item.content[0][0].suffix.includes("&nbsp;")).toBe(false);
    }));

  test("search should return each matching note once with many matches", () =>
    databaseTest().then(async (db) => {
      const ids = [];
      for (let i = 0; i < 2000; ++i)
        ids.push(
          await db.notes.add({
            title: `cafe ${i}`,
            content: { type: "tiptap", data: "<p>cafe</p>" }
          })
        );

      for (const sortOptions of [
        undefined,
        { sortBy: "dateCreated", sortDirection: "asc" }
      ]) {
        const result = await db.lookup.notesWithHighlighting(
          "cafe",
          db.notes.all,
          sortOptions
        );
        const found = await result.ids();
        expect(found).toHaveLength(ids.length);
        expect(new Set(found).size).toBe(ids.length);
      }
    }), 30000);

  test("search with a short query should not match html tags", () =>
    noteTest({
      title: "Test note",
      content: {
        type: "tiptap",
        data: "<p>Hello world</p><p>This is <u>note</u></p><p>This is another <i>note</i></p>"
      }
    }).then(async ({ db }) => {
      for (const query of ["p", "u"]) {
        const filtered = await db.lookup.notesWithHighlighting(
          query,
          db.notes.all
        );
        expect(filtered.length).toBe(0);
      }
    }));

  test("search with a short query should match text content", () =>
    noteTest({
      title: "Test note",
      content: {
        type: "tiptap",
        data: "<p>Hello world</p><p>This is <u>note</u></p>"
      }
    }).then(async ({ db }) => {
      const filtered = await db.lookup.notesWithHighlighting(
        "is",
        db.notes.all
      );
      expect(filtered.length).toBe(1);
      const item = await filtered.item(0);
      expect(item.item.title.length).toBeGreaterThan(0);
      expect(item.item.content.length).toBeGreaterThan(0);
    }));

  test("search should match text before the first tag", () =>
    noteTest({
      title: "Test note",
      content: {
        type: "tiptap",
        data: "Hello world<p>second line</p>"
      }
    }).then(async ({ db }) => {
      const filtered = await db.lookup.notesWithHighlighting(
        "wo",
        db.notes.all
      );
      expect(filtered.length).toBe(1);
    }));

  test("search with a short query should not match html entities", () =>
    noteTest({
      title: "Test note",
      content: {
        type: "tiptap",
        data: "<p>Tom&nbsp;&amp; Jerry &lt;3</p>"
      }
    }).then(async ({ db }) => {
      for (const query of ["sp", "nb", "am", "lt"]) {
        const filtered = await db.lookup.notesWithHighlighting(
          query,
          db.notes.all
        );
        expect(filtered.length).toBe(0);
      }
    }));

  test("search with a short query should match text after html entities", () =>
    noteTest({
      title: "Test note",
      content: {
        type: "tiptap",
        data: "<p>a&nbsp;&amp; sp</p>"
      }
    }).then(async ({ db }) => {
      const filtered = await db.lookup.notesWithHighlighting(
        "sp",
        db.notes.all
      );
      expect(filtered.length).toBe(1);
      const item = await filtered.item(0);
      expect(item.item.content.length).toBeGreaterThan(0);
    }));

  test("search with a short query should be case insensitive", () =>
    noteTest({
      title: "Test note",
      content: {
        type: "tiptap",
        data: "<p>IS here</p>"
      }
    }).then(async ({ db }) => {
      const filtered = await db.lookup.notesWithHighlighting(
        "is",
        db.notes.all
      );
      expect(filtered.length).toBe(1);
    }));

  test("search with a short query should match titles case insensitively", () =>
    noteTest({
      title: "AB title",
      content: {
        type: "tiptap",
        data: "<p>nothing</p>"
      }
    }).then(async ({ db }) => {
      const filtered = await db.lookup.notesWithHighlighting(
        "ab",
        db.notes.all
      );
      expect(filtered.length).toBe(1);
    }));

  test("search should keep matches next to underlined text", () =>
    noteTest({
      title: "Test note",
      content: {
        type: "tiptap",
        data: "<p>Hello world</p><p>This is <u>note</u> here</p>"
      }
    }).then(async ({ db }) => {
      const filtered = await db.lookup.notesWithHighlighting(
        "This",
        db.notes.all
      );
      const item = await filtered.item(0);
      expect(item.item.title.length).toBeGreaterThan(0);
      expect(item.item.content.length).toBe(1);
    }));

  test("search notes with parentheses in query should load the item", () =>
    noteTest({
      title: "(with parantheses)"
    }).then(async ({ db }) => {
      await db.notes.add(TEST_NOTE);
      const filtered = await db.lookup.notesWithHighlighting(
        "(with parantheses)",
        db.notes.all
      );
      const item = await filtered.item(0);
      expect(item.item).toBeDefined();
    }));

  test("search notes with brackets in query should load the item", () =>
    noteTest({
      title: "[with brackets]"
    }).then(async ({ db }) => {
      await db.notes.add(TEST_NOTE);
      const filtered = await db.lookup.notesWithHighlighting(
        "[with brackets]",
        db.notes.all
      );
      const item = await filtered.item(0);
      expect(item.item).toBeDefined();
    }));

  test("search should keep escaped html escaped in highlighted content", () =>
    databaseTest().then(async (db) => {
      await db.notes.add({
        title: "escaped",
        content: {
          type: "tiptap",
          data: `<p>&lt;img src=x onerror=alert(1)&gt; hello</p><p><a href="https://example.com/?a=1&amp;b=&quot;2&quot;">hello link</a></p>`
        }
      });

      const filtered = await db.lookup.notesWithHighlighting(
        "hello",
        db.notes.all
      );
      const { item } = await filtered.item(0);
      expect(item.rawContent).not.toContain("<img");
      expect(item.rawContent).toContain("&lt;img src=x onerror=alert(1)&gt; ");
      expect(item.rawContent).toContain(
        `href="https://example.com/?a=1&amp;b=&quot;2&quot;"`
      );
      expect(item.content[0][0].prefix).toBe("<img src=x onerror=alert(1)> ");
    }));

  test("search notes with unbalanced quotes should highlight the match", () =>
    noteTest({
      title: "quotes",
      content: {
        type: "tiptap",
        data: `<p>he said "hello" to the world</p>`
      }
    }).then(async ({ db }) => {
      for (const query of ['"hello', 'hello"']) {
        const filtered = await db.lookup.notesWithHighlighting(
          query,
          db.notes.all
        );
        const item = await filtered.item(0);
        expect(item.item).toBeDefined();
        expect(item.item.content.length).toBeGreaterThan(0);
      }
    }));

  test("search notes with short terms in boolean queries", () =>
    databaseTest().then(async (db) => {
      await db.notes.add({
        title: "first",
        content: { type: "tiptap", data: "<p>hello world</p>" }
      });
      await db.notes.add({
        title: "second",
        content: { type: "tiptap", data: "<p>the onyx stone</p>" }
      });

      const filtered = await db.lookup.notesWithHighlighting(
        "yx OR world",
        db.notes.all
      );
      expect(filtered.length).toBe(2);
      const matches = [];
      for (let i = 0; i < filtered.length; i++) {
        const { item } = await filtered.item(i);
        matches.push(item.content[0][0].match);
      }
      expect(matches.sort()).toEqual(["world", "yx"]);
    }));

  test("search should be diacritic agnostic", () =>
    databaseTest().then(async (db) => {
      await db.notes.add({ title: "outdoor café" });
      await db.notes.add({
        title: "today",
        content: { type: "tiptap", data: "<p>I went to café</p>" }
      });
      await db.notes.add({ title: "indoor cafe" });
      await db.notes.add({
        title: "yesterday",
        content: { type: "tiptap", data: "<p>I went to a cafe</p>" }
      });

      const searchWithoutDiacritics = await db.lookup.notesWithHighlighting(
        "cafe",
        db.notes.all
      );
      expect(searchWithoutDiacritics.length).toBe(4);

      const searchWithDiacritics = await db.lookup.notesWithHighlighting(
        "café",
        db.notes.all
      );
      expect(searchWithDiacritics.length).toBe(4);
    }));

  test("search should find text inside strikethrough (<s>) tags", () =>
    databaseTest().then(async (db) => {
      const id = await db.notes.add({
        title: "Todo",
        content: {
          type: "tiptap",
          data: "<p><s>Read books</s> and clean desk.</p>"
        }
      });

      for (const query of ["Read", "clean"]) {
        const results = await db.lookup.notesWithHighlighting(
          query,
          db.notes.all
        );
        expect(await results.ids()).toEqual([id]);
        const item = await results.item(0);
        expect(item.item.content.length).toBeGreaterThan(0);
      }
    }));

  test("should not reuse filters (aka mutate selector) between searches", () =>
    databaseTest().then(async (db) => {
      const note1Id = await db.notes.add({ title: "note 1" });
      const note2Id = await db.notes.add({ title: "note 2" });
      const note3Id = await db.notes.add({ title: "note 3" });
      const tag1Id = await db.tags.add({ title: "daily" });
      const tag2Id = await db.tags.add({ title: "academia" });
      await db.relations.add(
        { id: tag1Id, type: "tag" },
        { id: note1Id, type: "note" }
      );
      await db.relations.add(
        { id: tag2Id, type: "tag" },
        { id: note2Id, type: "note" }
      );

      /**
       * this test ensures that the selector passed to `notesWithHighlighting` is not mutated between searches
       */
      const selector = db.notes.all;

      const tag1SearchResults = await db.lookup.notesWithHighlighting(
        "tag:daily",
        selector
      );
      expect(await tag1SearchResults.ids()).toEqual([note1Id]);
      expect(await selector.ids()).toEqual([note1Id, note2Id, note3Id]);
      const bothTagResults = await db.lookup.notesWithHighlighting(
        "tag:daily tag:academia",
        selector
      );
      expect(await bothTagResults.ids()).toEqual([note1Id, note2Id]);
      expect(await selector.ids()).toEqual([note1Id, note2Id, note3Id]);
    }));
});
