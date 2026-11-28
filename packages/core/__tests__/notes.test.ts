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

import dayjs from "dayjs";
import Database from "../src/api/index.js";
import { createKeySelector, groupArray } from "../src/utils/grouping.js";
import {
  databaseTest,
  noteTest,
  TEST_NOTE,
  TEST_NOTEBOOK,
  IMG_CONTENT,
  loginFakeUser,
  delay
} from "./utils/index.js";
import { test, expect } from "vitest";
import { GroupOptions, Note } from "../src/types.js";
import { sql } from "@streetwriters/kysely";
import MockDate from "mockdate";

async function createAndAddNoteToNotebook(
  db: Database,
  noteId: string,
  options: {
    notebookTitle: string;
    subNotebookTitle: string;
  }
) {
  const { notebookTitle, subNotebookTitle } = options;
  const notebookId = await db.notebooks.add({ title: notebookTitle });
  if (!notebookId) throw new Error("Could not create notebook");

  const subNotebookId = await db.notebooks.add({ title: subNotebookTitle });
  if (!subNotebookId) throw new Error("Could not create sub notebook");

  await db.relations.add(
    { type: "notebook", id: notebookId },
    { type: "notebook", id: subNotebookId }
  );

  await db.notes.addToNotebook(subNotebookId, noteId);

  return { subNotebookId, notebookId };
}

test("add invalid note", () =>
  databaseTest().then(async (db) => {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    await expect(db.notes.add()).rejects.toThrow();

    await expect(db.notes.add({})).rejects.toThrow();

    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    await expect(db.notes.add({ hello: "world" })).rejects.toThrow();
  }));

test("add note", () =>
  noteTest().then(async ({ db, id }) => {
    expect(await db.notes.exists(id)).toBe(true);
  }));

test("get note content", () =>
  noteTest().then(async ({ db, id }) => {
    const note = await db.notes.note(id);
    const content = await db.content.get(note.contentId);
    expect(content?.data).toStrictEqual(TEST_NOTE.content.data);
  }));

test("delete note", () =>
  noteTest().then(async ({ db, id }) => {
    const notebookId = await db.notebooks.add(TEST_NOTEBOOK);
    if (!notebookId) throw new Error("Could not create notebook.");

    const subNotebookId = await db.notebooks.add({ title: "hello" });
    if (!notebookId) throw new Error("Could not create sub notebook.");

    await db.relations.add(
      { type: "notebook", id: notebookId },
      { type: "notebook", id: subNotebookId }
    );

    await db.notes.addToNotebook(subNotebookId, id);

    await db.notes.moveToTrash(id);

    expect(await db.notes.note(id)).toBeUndefined();
    expect(await db.notebooks.totalNotes(notebookId)).toStrictEqual([0]);
    expect(await db.notebooks.totalNotes(subNotebookId)).toStrictEqual([0]);
  }));

test("get all notes", () =>
  noteTest().then(async ({ db }) => {
    expect(await db.notes.all.count()).toBeGreaterThan(0);
  }));

test("note without a title should get a premade title", () =>
  noteTest().then(async ({ db, id }) => {
    const note = await db.notes.note(id);
    expect(note?.title.startsWith("Note ")).toBe(true);
  }));

test("setting note title to empty should set the default title", () =>
  noteTest({ title: "I am some title" }).then(async ({ db, id }) => {
    await db.notes.add({ id, title: "" });
    const note = await db.notes.note(id);
    expect(note?.title.startsWith("Note ")).toBe(true);
  }));

test("changing content shouldn't reset the note title ", () =>
  noteTest({ title: "I am a note" }).then(async ({ db, id }) => {
    await db.notes.add({
      id,
      content: {
        type: TEST_NOTE.content.type,
        data: "<p>This is a very colorful existence.</p>"
      }
    });
    const note = await db.notes.note(id);
    expect(note?.title).toBe("I am a note");
  }));

test("note title with headline format should keep generating headline title until title is edited", () =>
  noteTest().then(async ({ db }) => {
    await db.settings.setTitleFormat("$headline$");
    const id = await db.notes.add({
      content: {
        type: TEST_NOTE.content.type,
        data: "<p>super delicious note</p>"
      }
    });

    let note = await db.notes.note(id);
    expect(note?.title).toBe("super delicious note");

    await db.notes.add({
      id,
      content: {
        type: TEST_NOTE.content.type,
        data: "<p>super duper delicious note</p>"
      }
    });

    note = await db.notes.note(id);
    expect(note?.title).toBe("super duper delicious note");

    await db.notes.add({
      id,
      title: "not delicious anymore",
      content: {
        type: TEST_NOTE.content.type,
        data: "<p>super duper delicious note</p>"
      }
    });

    note = await db.notes.note(id);
    expect(note?.title).toBe("not delicious anymore");

    await db.notes.add({
      id,
      content: {
        type: TEST_NOTE.content.type,
        data: "<p>super duper extra delicious note</p>"
      }
    });

    note = await db.notes.note(id);
    expect(note?.title).toBe("not delicious anymore");
  }));

test("note title with headline format should update on every headline change", () =>
  noteTest().then(async ({ db }) => {
    await db.settings.setTitleFormat("$headline$");
    const id = await db.notes.add({
      content: { type: TEST_NOTE.content.type, data: "<p>first</p>" }
    });

    // headline unchanged: should not affect the next title update
    await db.notes.add({
      id,
      content: {
        type: TEST_NOTE.content.type,
        data: "<p>first</p><p>body</p>"
      }
    });
    expect((await db.notes.note(id))?.title).toBe("first");

    for (const headline of ["second", "third", "fourth"]) {
      await db.notes.add({
        id,
        content: { type: TEST_NOTE.content.type, data: `<p>${headline}</p>` }
      });
      expect((await db.notes.note(id))?.title).toBe(headline);
    }
  }));

test("note title with custom format should substitute all variables on every headline change", () =>
  noteTest().then(async ({ db }) => {
    MockDate.set("2000-11-22 11:25");
    try {
      await db.settings.setTitleFormat("$date$ $day$ #$count$ $headline$");
      await db.settings.setDateFormat("DD-MM-YYYY");
      await db.settings.setDayFormat("short");

      const id = await db.notes.add({
        content: { type: TEST_NOTE.content.type, data: "<p>f</p>" }
      });
      expect((await db.notes.note(id))?.title).toBe("22-11-2000 Wed #2 f");

      // date/day variables should keep using the note's creation date
      MockDate.set("2000-11-23 09:00");

      for (const headline of ["fi", "fir", "first"]) {
        await db.notes.add({
          id,
          content: { type: TEST_NOTE.content.type, data: `<p>${headline}</p>` }
        });
        expect((await db.notes.note(id))?.title).toBe(
          `22-11-2000 Wed #2 ${headline}`
        );
      }
    } finally {
      MockDate.reset();
    }
  }));

[
  ["simple p tag", "<p>headline</p>", "headline"],
  ["across multiple tags", "<h1>title</h1><ol><li>list</li></ol>", "title"],
  ["empty first p tag", "<p></p><p>actual title</p>", "actual title"],
  [
    "content with exceeded HEADLINE_CHARACTER_LIMIT",
    "<p><strong>head</strong><em>line</em>Lorem ipsum dolor sit amet, consectetur adipiscing elit. Nullam rutrum ex ac eros egestas, ut rhoncus felis faucibus. Mauris tempor orci nisl, vitae pulvinar turpis convallis n</p>",
    "headlineLorem ipsum dolor sit amet, consectetur adipiscing e"
  ]
].forEach(([testCase, content, expectedHeadline]) => {
  test(`note title with headline format should generate headline title up to 60 characters - ${testCase}`, () =>
    noteTest().then(async ({ db }) => {
      await db.settings.setTitleFormat("$headline$");
      const id = await db.notes.add({
        content: {
          type: TEST_NOTE.content.type,
          data: content
        }
      });
      const note = await db.notes.note(id);
      expect(note?.title).toBe(expectedHeadline);
    }));
});

test("note title with headline format should not generate headline title if title was set during note creation", () =>
  noteTest({ title: "already set title" }).then(async ({ db, id }) => {
    await db.settings.setTitleFormat("$headline$");
    await db.notes.add({
      id,
      content: {
        type: TEST_NOTE.content.type,
        data: "<p>some note content</p>"
      }
    });
    const note = await db.notes.note(id);
    expect(note?.title).toBe("already set title");
  }));

test("note should get headline from first paragraph in content", () =>
  noteTest({
    ...TEST_NOTE,
    content: {
      type: TEST_NOTE.content.type,
      data: "<p>This is a very colorful existence.</p>"
    }
  }).then(async ({ db, id }) => {
    const note = await db.notes.note(id);
    expect(note?.headline).toBe("This is a very colorful existence.");
  }));

test("note headline should be capped at 350 characters", () =>
  noteTest({
    content: {
      type: TEST_NOTE.content.type,
      data: `<p>${"a".repeat(400)}</p>`
    }
  }).then(async ({ db, id }) => {
    const note = await db.notes.note(id);
    expect(note?.headline).toHaveLength(350);
    expect(note?.headline).toBe("a".repeat(350));
  }));

test("note should not get headline if there is no p tag", () =>
  noteTest({
    ...TEST_NOTE,
    content: {
      type: TEST_NOTE.content.type,
      data: `<ol style="list-style-type: decimal;" data-mce-style="list-style-type: decimal;"><li>Hello I won't be a headline :(</li><li>Me too.</li><li>Gold.</li></ol>`
    }
  }).then(async ({ db, id }) => {
    const note = await db.notes.note(id);
    expect(note?.headline).toBe("");
  }));

test("note title should allow trailing space", () =>
  noteTest({ title: "Hello ", content: TEST_NOTE.content }).then(
    async ({ db, id }) => {
      const note = await db.notes.note(id);
      expect(note?.title).toBe("Hello ");
    }
  ));

test("note title should not allow newlines", () =>
  noteTest({ title: "Hello\nhello", content: TEST_NOTE.content }).then(
    async ({ db, id }) => {
      const note = await db.notes.note(id);
      expect(note?.title).toBe("Hello hello");
    }
  ));

test("update note", () =>
  noteTest().then(async ({ db, id }) => {
    const noteData = {
      id,
      title: "I am a new title",
      content: {
        type: TEST_NOTE.content.type,
        data: '<p data-block-id="p1"><br/></p>'
      },
      pinned: true,
      favorite: true
      // colors: ["red", "blue"]
    };
    await db.notes.add(noteData);
    const note = await db.notes.note(id);
    const content = await db.content.get(note.contentId);

    expect(note?.title).toBe(noteData.title);
    expect(content.data).toStrictEqual(noteData.content.data);
    expect(note?.pinned).toBe(true);
    expect(note?.favorite).toBe(true);
  }));

test("get note tags", () =>
  noteTest({
    ...TEST_NOTE
  }).then(async ({ db, id }) => {
    const tag = await db.tags.add({ title: "hello" });
    await db.relations.add({ type: "tag", id: tag }, { type: "note", id });
    expect(await db.notes.tags(id)).toEqual([await db.tags.tag(tag)]);
  }));

test("get favorite notes", () =>
  noteTest({
    ...TEST_NOTE,
    favorite: true
  }).then(async ({ db }) => {
    expect(await db.notes.favorites.count()).toBeGreaterThan(0);
  }));

test("get pinned notes", () =>
  noteTest({
    ...TEST_NOTE,
    pinned: true
  }).then(async ({ db }) => {
    expect(await db.notes.pinned.count()).toBeGreaterThan(0);
  }));

test("pin note", () =>
  noteTest().then(async ({ db, id }) => {
    await db.notes.pin(true, id);
    const note = await db.notes.note(id);
    expect(note.pinned).toBe(true);
  }));

test("favorite note", () =>
  noteTest().then(async ({ db, id }) => {
    await db.notes.favorite(true, id);
    const note = await db.notes.note(id);
    expect(note.favorite).toBe(true);
  }));

test("add note to subnotebook", () =>
  noteTest().then(async ({ db, id }) => {
    const { subNotebookId, notebookId } = await createAndAddNoteToNotebook(
      db,
      id,
      {
        notebookTitle: "Hello",
        subNotebookTitle: "Home"
      }
    );

    expect(
      await db.relations
        .from({ type: "notebook", id: notebookId }, "notebook")
        .count()
    ).toBe(1);
    expect(await db.notebooks.totalNotes(subNotebookId)).toStrictEqual([1]);
    expect(await db.notebooks.totalNotes(notebookId)).toStrictEqual([1]);
  }));

test("duplicate note to topic should not be added", () =>
  noteTest().then(async ({ db, id }) => {
    const { subNotebookId } = await createAndAddNoteToNotebook(db, id, {
      notebookTitle: "Hello",
      subNotebookTitle: "Home"
    });
    expect(await db.notebooks.totalNotes(subNotebookId)).toStrictEqual([1]);
  }));

test("add the same note to 2 notebooks", () =>
  noteTest().then(async ({ db, id }) => {
    const nb1 = await createAndAddNoteToNotebook(db, id, {
      notebookTitle: "Hello",
      subNotebookTitle: "Home"
    });
    const nb2 = await createAndAddNoteToNotebook(db, id, {
      notebookTitle: "Hello2",
      subNotebookTitle: "Home2"
    });

    expect(
      await db.relations
        .from({ type: "notebook", id: nb1.subNotebookId }, "note")
        .has(id)
    ).toBe(true);
    expect(
      await db.relations
        .from({ type: "notebook", id: nb2.subNotebookId }, "note")
        .has(id)
    ).toBe(true);
    expect(
      await db.relations.to({ type: "note", id }, "notebook").count()
    ).toBe(2);
  }));

test("moving note to same notebook and topic should do nothing", () =>
  noteTest().then(async ({ db, id }) => {
    const { subNotebookId } = await createAndAddNoteToNotebook(db, id, {
      notebookTitle: "Home",
      subNotebookTitle: "Hello"
    });

    await db.notes.addToNotebook(subNotebookId, id);

    expect(
      await db.relations.to({ type: "note", id }, "notebook").count()
    ).toBe(1);
  }));

test("export note to html", () =>
  noteTest().then(async ({ db, id }) => {
    const html = await db.notes.export(id, { format: "html" });
    if (!html) throw new Error("Failed to export.");
    expect(html.includes(TEST_NOTE.content.data)).toBeTruthy();
  }));

test("export note to md", () =>
  noteTest().then(async ({ db, id }) => {
    const md = await db.notes.export(id, { format: "md" });
    if (!md) throw new Error("Failed to export.");
    expect(md).toBeTypeOf("string");
    expect(md.includes(`Hello This is colorful\n`)).toBeTruthy();
  }));

test("export note to txt", () =>
  noteTest().then(async ({ db, id }) => {
    const txt = await db.notes.export(id, { format: "txt" });
    if (!txt) throw new Error("Failed to export.");

    expect(txt.includes("Hello")).toBeTruthy();
  }));

test("deleting a colored note should remove it from that color", () =>
  noteTest().then(async ({ db, id }) => {
    const colorId = await db.colors.add({
      title: "yellow",
      colorCode: "#ffff22"
    });
    const color = db.colors.color(colorId);
    if (!color) throw new Error("Failed to add color.");

    await db.relations.add(
      { id: colorId, type: "color" },
      { id, type: "note" }
    );

    expect(
      await db.relations.from({ id: colorId, type: "color" }, "note").has(id)
    ).toBe(true);

    await db.notes.moveToTrash(id);

    expect(
      await db.relations.from({ id: colorId, type: "color" }, "note").has(id)
    ).toBe(false);
  }));

test("note's content should follow note's localOnly property", () =>
  noteTest().then(async ({ db, id }) => {
    await db.notes.localOnly(true, id);
    let note = await db.notes.note(id);

    expect(note.localOnly).toBe(true);
    let content = await db.content.get(note.contentId);
    expect(content?.localOnly).toBe(true);

    await db.notes.localOnly(false, id);
    note = await db.notes.note(id);

    expect(note.localOnly).toBe(false);
    content = await db.content.get(note.contentId);
    expect(content?.localOnly).toBe(false);
  }));

test("toggling localOnly should mark the note's content as unsynced", () =>
  noteTest().then(async ({ db, id }) => {
    const note = await db.notes.note(id);
    const markSynced = () =>
      db
        .sql()
        .updateTable("content")
        .set({ synced: true })
        .where("id", "=", note.contentId!)
        .execute();
    const isSynced = async () =>
      (await db.content.get(note.contentId!))?.synced;

    await markSynced();
    await db.notes.localOnly(true, id);
    expect(await isSynced()).toBe(false);

    await markSynced();
    await db.notes.localOnly(false, id);
    expect(await isSynced()).toBe(false);
  }));

test("grouping items where item.title is empty or undefined shouldn't throw", () => {
  expect(
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    groupArray(
      [{ title: "" }],
      createKeySelector({
        groupBy: "abc",
        sortBy: "title",
        sortDirection: "asc"
      })
    )
  ).toBeTruthy();
});

test("note content should not contain image base64 data after save", () =>
  noteTest().then(async ({ db, id }) => {
    await loginFakeUser(db);

    await db.notes.add({ id, content: { type: "tiptap", data: IMG_CONTENT } });
    const note = await db.notes.note(id);
    const content = await db.content.get(note.contentId);

    expect(content.data).not.toContain(`src="data:image/png;`);
    expect(content.data).not.toContain(`src=`);
  }));

test("adding a note with an invalid tag should clean the tag array", () =>
  databaseTest().then(async (db) => {
    await expect(
      db.notes.add({
        ...TEST_NOTE,
        id: "helloworld",
        tags: ["    "]
      })
    ).resolves.toBe("helloworld");

    expect(
      await db.relations.to({ id: "helloworld", type: "note" }, "tag").count()
    ).toBe(0);
  }));

const groups: { notes: () => Partial<Note>[]; groupOptions: GroupOptions[] }[] =
  [
    {
      notes: () => {
        const alphabet =
          "6789ABCDEFGHIJKLMNOPQRSTUVWMNOPQGHIJKLMNOPQRS0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/.=-";
        const notes: Partial<Note>[] = [];
        for (let i = 0; i < alphabet.length; ++i) {
          const letter = alphabet[i];
          const letter2 = alphabet[alphabet.length - i];
          notes.push({ title: `${letter}${letter2}` });
        }
        return notes;
      },
      groupOptions: [
        {
          groupBy: "abc",
          sortDirection: "asc",
          sortBy: "title"
        },
        {
          groupBy: "abc",
          sortDirection: "desc",
          sortBy: "title"
        },
        {
          groupBy: "none",
          sortDirection: "asc",
          sortBy: "title"
        },
        {
          groupBy: "none",
          sortDirection: "desc",
          sortBy: "title"
        }
      ]
    },
    {
      notes: () => {
        const notes: Partial<Note>[] = [];
        const now = dayjs(1711420693667);
        const months = [3, 8, 6, 4, 7, 9, 1, 4, 6, 7, 10, 11];
        for (const month of months) {
          const date = now.add(month, "month").valueOf();
          notes.push({
            title: `Note in ${now.add(month, "month").month()} - ${month}`,
            dateCreated: date,
            dateEdited: date
          });
        }
        return notes;
      },
      groupOptions: [
        {
          groupBy: "month",
          sortDirection: "desc",
          sortBy: "dateCreated"
        },
        {
          groupBy: "month",
          sortDirection: "asc",
          sortBy: "dateCreated"
        },
        {
          groupBy: "month",
          sortDirection: "asc",
          sortBy: "dateEdited"
        },
        {
          groupBy: "month",
          sortDirection: "desc",
          sortBy: "dateEdited"
        },
        {
          groupBy: "none",
          sortDirection: "desc",
          sortBy: "dateEdited"
        },
        {
          groupBy: "none",
          sortDirection: "asc",
          sortBy: "dateEdited"
        },
        {
          groupBy: "none",
          sortDirection: "asc",
          sortBy: "dateCreated"
        },
        {
          groupBy: "none",
          sortDirection: "desc",
          sortBy: "dateCreated"
        },
        {
          groupBy: "week",
          sortDirection: "asc",
          sortBy: "dateCreated"
        },
        {
          groupBy: "week",
          sortDirection: "desc",
          sortBy: "dateCreated"
        },
        {
          groupBy: "week",
          sortDirection: "asc",
          sortBy: "dateEdited"
        },
        {
          groupBy: "week",
          sortDirection: "desc",
          sortBy: "dateEdited"
        }
      ]
    },
    {
      notes: () => {
        const notes: Partial<Note>[] = [];
        const now = dayjs(1711420693667);
        const years = [3, 8, 6, 4, 7, 9, 1, 4, 6, 7, 10, 11];
        for (const year of years) {
          const date = now.add(year, "year").valueOf();
          notes.push({
            title: `Note in ${now.add(year, "year").year()} - ${year}`,
            dateCreated: date,
            dateEdited: date
          });
        }
        return notes;
      },
      groupOptions: [
        {
          groupBy: "year",
          sortDirection: "desc",
          sortBy: "dateCreated"
        },
        {
          groupBy: "year",
          sortDirection: "asc",
          sortBy: "dateCreated"
        },
        {
          groupBy: "year",
          sortDirection: "asc",
          sortBy: "dateEdited"
        },
        {
          groupBy: "year",
          sortDirection: "desc",
          sortBy: "dateEdited"
        }
      ]
    },
    {
      notes: () => {
        const notes: Partial<Note>[] = [];
        const ranges = {
          Recent: [0, 7],
          "Last week": [7, 14],
          Older: [14, 28]
        };
        for (const key in ranges) {
          const range = ranges[key];
          for (let i = range[0]; i < range[1]; i++) {
            const date = dayjs().subtract(i, "days").toDate().getTime();

            notes.push({
              title: `Note in ${key} - ${i}`,
              dateCreated: date,
              dateEdited: date
            });
          }
        }

        return notes;
      },
      groupOptions: [
        {
          groupBy: "default",
          sortDirection: "desc",
          sortBy: "dateCreated"
        },
        {
          groupBy: "default",
          sortDirection: "asc",
          sortBy: "dateCreated"
        },
        {
          groupBy: "default",
          sortDirection: "asc",
          sortBy: "dateEdited"
        },
        {
          groupBy: "default",
          sortDirection: "desc",
          sortBy: "dateEdited"
        }
      ]
    }
  ];

for (const group of groups) {
  const notes = group.notes();
  for (const groupOptions of group.groupOptions) {
    const title = `group notes by ${groupOptions.groupBy}, sort by ${groupOptions.sortBy}, direction ${groupOptions.sortDirection}`;
    test(`${title}`, () =>
      databaseTest().then(async (db) => {
        await Promise.all(notes.map((note) => db.notes.add(note)));
        await db.notes.add({ title: `Pinned note`, pinned: true });
        await db.notes.add({
          title: `Conflicted`,
          conflicted: true
        });
        const grouping = await db.notes.all.grouped(groupOptions);
        const items: string[] = [];
        for (let i = 0; i < grouping.length; i++) {
          const item = await grouping.item(i);
          if (item.group) items.push(`GROUP: ${item.group.title}`);
          if (item.item) items.push(item.item.title);
        }
        expect(items).toMatchSnapshot();
      }));
  }
}

test("natural sorting of numbered note titles", () =>
  databaseTest().then(async (db) => {
    const titles = [
      "Lesson 10",
      "Lesson 1",
      "Lesson 2",
      "10. Intro",
      "1. Intro",
      "2. Intro"
    ];
    for (const title of titles) {
      await db.notes.add({ title });
    }

    const asc = await db.notes.all.grouped({
      groupBy: "none",
      sortBy: "title",
      sortDirection: "asc"
    });
    const ascTitles: string[] = [];
    for (let i = 0; i < asc.length; i++) {
      const item = await asc.item(i);
      if (item.item) ascTitles.push(item.item.title);
    }

    expect(ascTitles).toEqual([
      "1. Intro",
      "2. Intro",
      "10. Intro",
      "Lesson 1",
      "Lesson 2",
      "Lesson 10"
    ]);
  }));

for (const groupBy of ["default", "week", "month", "year", "abc"] as const) {
  for (const sortBy of ["title", "dateCreated", "dateEdited"] as const) {
    for (const sortDirection of ["asc", "desc"] as const) {
      const options: GroupOptions = { groupBy, sortBy, sortDirection };
      test(`items should be under their own group when grouped by ${groupBy}, sorted by ${sortBy} (${sortDirection})`, () =>
        databaseTest().then(async (db) => {
          // ages cross the recent/last week/older thresholds and calendar
          // weeks; first letters alternate when ordered by date
          const titles = [
            "alpha",
            "Bravo",
            "apple",
            "banana",
            "Avocado",
            "berry"
          ];
          const ages = [0, 6, 8, 13, 15, 400];
          for (let i = 0; i < titles.length; i++) {
            const date = dayjs().subtract(ages[i], "days").valueOf();
            await db.notes.add({
              title: titles[i],
              dateCreated: date,
              dateEdited: date
            });
          }

          const keySelector = createKeySelector(options);
          const grouping = await db.notes.all.grouped(options);
          const headers: string[] = [];
          let currentHeader = "";
          for (let i = 0; i < grouping.length; i++) {
            const { item, group } = await grouping.item(i);
            if (group) {
              headers.push(group.title);
              currentHeader = group.title;
            }
            expect(keySelector(item!)).toBe(currentHeader);
          }
          expect(new Set(headers).size).toBe(headers.length);

          const groups = (await grouping.groups!()).map((g) => g.group.title);
          expect(groups).toStrictEqual(headers);
        }));
    }
  }
}

test("get archived notes", () =>
  noteTest().then(async ({ db, id }) => {
    await db.notes.archive(true, id);
    expect(await db.notes.archived.count()).toBeGreaterThan(0);
  }));

test("archive note", () =>
  noteTest().then(async ({ db, id }) => {
    await db.notes.archive(true, id);
    const note = await db.notes.note(id);
    expect(note?.archived).toBe(true);
  }));

test("unarchive note", () =>
  noteTest().then(async ({ db, id }) => {
    await db.notes.archive(true, id);
    await db.notes.archive(false, id);
    const note = await db.notes.note(id);
    expect(note?.archived).toBe(false);
  }));

test("archiving note should update cache.archived", () =>
  noteTest().then(async ({ db, id }) => {
    await db.notes.archive(true, id);
    const note = await db.notes.note(id);
    expect(db.notes.cache.archived).toEqual([note?.id]);
  }));

test("un-archiving note should update cache.archived", () =>
  noteTest().then(async ({ db, id }) => {
    await db.notes.archive(true, id);
    const note = await db.notes.note(id);
    expect(db.notes.cache.archived).toEqual([note?.id]);

    await db.notes.archive(false, id);
    expect(db.notes.cache.archived).toEqual([]);
  }));

test("archived note shouldn't be in all notes", () =>
  noteTest().then(async ({ db, id }) => {
    await db.notes.archive(true, id);
    expect(await db.notes.all.count()).toBe(0);
  }));

test("archived note shouldn't be in favorites", () =>
  noteTest().then(async ({ db, id }) => {
    await db.notes.favorite(true, id);
    await db.notes.archive(true, id);
    expect(await db.notes.favorites.count()).toBe(0);
  }));

test("edit note's created date", () =>
  noteTest().then(async ({ db, id }) => {
    const date = new Date("2020-01-01T10:00:00Z");
    await db.notes.add({ id, dateCreated: date.valueOf() });
    const note = await db.notes.note(id);
    expect(note?.dateCreated).toBe(date.valueOf());
  }));

test("get notes with expiryDate set", () =>
  noteTest().then(async ({ db, id }) => {
    const expiredOn = dayjs().add(5, "minute").toDate().getTime();
    await db.notes.setExpiryDate(expiredOn, id);
    const note = await db.notes.note(id);
    expect(note?.expiryDate.value).toBe(expiredOn);
    const expiredNote = await db.notes.all.filter
      .where(sql.raw("json_extract(expiryDate, '$.value')"), ">", Date.now())
      .select("expiryDate")
      .execute();

    expect(expiredNote.length).toBe(1);
  }));

test("unset expiryDate", () =>
  noteTest().then(async ({ db, id }) => {
    const expiredOn = dayjs().add(5, "minute").toDate().getTime();
    await db.notes.setExpiryDate(expiredOn, id);
    const note = await db.notes.note(id);
    expect(note?.expiryDate.value).toBe(expiredOn);
    const expiringNote = await db.notes.all.filter
      .where(sql.raw("json_extract(expiryDate, '$.value')"), ">", Date.now())
      .select("expiryDate")
      .execute();

    expect(expiringNote.length).toBe(1);

    await db.notes.setExpiryDate(null, id);

    const notExpiringNote = await db.notes.all.filter
      .where(sql.raw("json_extract(expiryDate, '$.value')"), ">", Date.now())
      .select("expiryDate")
      .execute();

    expect(notExpiringNote.length).toBe(0);
  }));

test("Delete note on expiryDate", () =>
  noteTest().then(async ({ db, id }) => {
    const expiredOn = dayjs().add(1, "second").toDate().getTime();
    await db.notes.setExpiryDate(expiredOn, id);
    const note = await db.notes.note(id);
    expect(note?.expiryDate.value).toBe(expiredOn);
    await delay(2000);
    db.notes.deleteExpiredNotes();
    const expiredNote = await db.notes.all.filter
      .where(sql.raw("json_extract(expiryDate, '$.value')"), ">", Date.now())
      .select("expiryDate")
      .execute();
    expect(expiredNote.length).toBe(0);
  }));
