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

// Runs against a local Appojournal sync server:
//   (servers/sync) npm run dev
//   (packages/core) APPO_SYNC_URL=http://127.0.0.1:8788 npm run test:e2e -- appo-sync
import { test, expect } from "vitest";
import { databaseTest } from "../__tests__/utils/index.js";
import Database from "../src/api/index.js";

const SERVER = process.env.APPO_SYNC_URL;
const run = SERVER ? test : test.skip;

async function device() {
  const db = await databaseTest();
  db.appoSync.serverOrigin = SERVER;
  return db;
}

async function rawServerItems(db: Database) {
  const state = await db.appoSync.getState();
  const res = await fetch(`${SERVER}/api/sync/pull?since=0`, {
    headers: { Authorization: `Bearer ${state!.token}` }
  });
  return JSON.stringify(await res.json());
}

const content = (text: string) => ({
  type: "tiptap" as const,
  data: `<p>${text}</p>`
});

run(
  "two devices sync notes end-to-end encrypted, recovery works",
  async () => {
    const username =
      "e2e" + Math.random().toString(36).slice(2, 10) + "@example.com";
    const password = "correct horse battery staple";

    // Device A: signs up with existing local notes
    const a = await device();
    const noteId = await a.notes.add({
      title: "Secret diary title",
      content: content("Dear diary, top secret words")
    });
    const notebookId = await a.notebooks.add({ title: "Journal" });
    await a.notes.addToNotebook(notebookId, noteId!);
    const { recoveryKey } = await a.appoSync.signup(username, password);
    expect(recoveryKey).toMatch(/^([0-9a-f]{8}-){7}[0-9a-f]{8}$/);
    expect(await a.sync({ type: "full" })).toBe(true);

    // The server only has ciphertext
    const raw = await rawServerItems(a);
    expect(raw).not.toContain("Secret diary");
    expect(raw).not.toContain("top secret");
    expect(raw).not.toContain(noteId);
    expect(raw).not.toContain('"note"');

    // Wrong password is refused
    const x = await device();
    await expect(
      x.appoSync.login(username, "wrong password")
    ).rejects.toThrow();

    // Device B: signs in and gets everything
    const b = await device();
    await b.appoSync.login(username, password);
    await b.sync({ type: "full" });
    const noteB = await b.notes.note(noteId!);
    expect(noteB?.title).toBe("Secret diary title");
    const contentB = await b.content.findByNoteId(noteId!);
    expect(contentB?.data).toContain("top secret words");
    expect((await b.notebooks.all.items()).map((n) => n.title)).toContain(
      "Journal"
    );

    // B edits, A receives
    await b.notes.add({ id: noteId, title: "Edited on B" });
    await b.sync({ type: "full" });
    await a.sync({ type: "full" });
    expect((await a.notes.note(noteId!))?.title).toBe("Edited on B");

    // A deletes for good, B receives
    await a.notes.moveToTrash(noteId!);
    await a.sync({ type: "full" });
    await b.sync({ type: "full" });
    expect((await b.notes.note(noteId!))?.title).toBeFalsy();

    // Device C: forgot the password, uses the recovery key
    const c = await device();
    await c.appoSync.recover(username, recoveryKey, "a brand new password");
    await c.sync({ type: "full" });
    expect((await c.notebooks.all.items()).map((n) => n.title)).toContain(
      "Journal"
    );
    const d = await device();
    await expect(d.appoSync.login(username, password)).rejects.toThrow();
    await d.appoSync.login(username, "a brand new password");

    // Going back to local-only keeps local notes; deleting the account
    // removes the online copy.
    await b.appoSync.logout();
    expect(await b.appoSync.isLoggedIn()).toBe(false);
    expect((await b.notebooks.all.items()).length).toBeGreaterThan(0);
    await d.appoSync.deleteAccount("a brand new password");
    const e = await device();
    await expect(
      e.appoSync.login(username, "a brand new password")
    ).rejects.toThrow();
  },
  120 * 1000
);

run(
  "one account holds several journals, kept apart",
  async () => {
    const username =
      "e2ej" + Math.random().toString(36).slice(2, 10) + "@example.com";
    const password = "correct horse battery staple";

    const a = await device();
    await a.notes.add({ title: "Main journal entry" });
    await a.appoSync.signup(username, password);
    await a.appoSync.saveJournalName("Diario");
    await a.sync({ type: "full" });

    // A second journal on another device of the same account
    const b = await device();
    await b.notes.add({ title: "Work journal entry" });
    await b.appoSync.login(username, password);
    const workId = await b.appoSync.createJournal("Lavoro");
    await b.appoSync.useJournal(workId);
    await b.sync({ type: "full" });
    // b only has its own note, not the main journal's
    expect((await b.notes.all.items()).map((n) => n.title)).toEqual([
      "Work journal entry"
    ]);

    const journals = await a.appoSync.listJournals();
    expect(journals.map((j) => j.name).sort()).toEqual(["Diario", "Lavoro"]);

    // Opening "Lavoro" on a new device brings only its notes
    const c = await device();
    await c.appoSync.login(username, password);
    await c.appoSync.useJournal(workId);
    await c.sync({ type: "full" });
    expect((await c.notes.all.items()).map((n) => n.title)).toEqual([
      "Work journal entry"
    ]);

    // Handing the session to another local journal works without signing in
    const d = await device();
    await d.appoSync.importSession(await a.appoSync.exportSession());
    await d.sync({ type: "full" });
    expect((await d.notes.all.items()).map((n) => n.title)).toEqual([
      "Main journal entry"
    ]);

    // Deleting an online journal needs the password
    await expect(a.appoSync.deleteJournal(workId, "nope")).rejects.toThrow();
    await a.appoSync.deleteJournal(workId, password);
    expect((await a.appoSync.listJournals()).map((j) => j.name)).toEqual([
      "Diario"
    ]);
  },
  120 * 1000
);

run(
  "the note tree (sub-notes, folder text) syncs; edits from two devices merge",
  async () => {
    const username =
      "e2et" + Math.random().toString(36).slice(2, 10) + "@example.com";
    const password = "correct horse battery staple";

    const a = await device();
    await a.appoSync.signup(username, password);
    const parent = await a.notes.add({
      title: "Parent",
      content: content("parent text")
    });
    const child = await a.notes.add({
      title: "Child",
      content: content("child text")
    });
    // A sub-note is a note -> note relation.
    await a.relations.add(
      { type: "note", id: parent! },
      { type: "note", id: child! }
    );
    // A folder's own text lives in a note inside the folder.
    const folder = await a.notebooks.add({ title: "Folder" });
    const cover = await a.notes.add({
      id: "c0ffee" + Math.random().toString(16).slice(2, 12),
      title: "Folder",
      content: content("folder text")
    });
    await a.notes.addToNotebook(folder!, cover!);
    await a.sync({ type: "full" });

    const b = await device();
    await b.appoSync.login(username, password);
    await b.sync({ type: "full" });
    const children = await b.relations
      .from({ type: "note", id: parent! }, "note")
      .get();
    expect(children.map((r) => r.toId)).toEqual([child]);
    const inFolder = await b.relations
      .from({ type: "notebook", id: folder! }, "note")
      .get();
    expect(inFolder.map((r) => r.toId)).toEqual([cover]);
    const coverNote = await b.notes.note(cover!);
    expect(
      (await b.content.get(coverNote!.contentId!))?.data as string
    ).toContain("folder text");

    // Both devices write in the same note before syncing: nothing is lost
    // and both end with the same text.
    const p = (...lines: string[]) => lines.map((l) => `<p>${l}</p>`).join("");
    await a.notes.add({
      id: parent!,
      content: { type: "tiptap", data: p("parent text", "line from A") }
    });
    await b.notes.add({
      id: parent!,
      content: { type: "tiptap", data: p("parent text edited by B") }
    });
    await a.sync({ type: "full" });
    await b.sync({ type: "full" });
    await a.sync({ type: "full" });
    const textOf = async (db: Database) =>
      (await db.content.get((await db.notes.note(parent!))!.contentId!))
        ?.data as string;
    const plain = (html: string) => html.replace(/ data-block-id="[^"]*"/g, "");
    expect(plain(await textOf(b))).toBe(
      p("parent text edited by B", "line from A")
    );
    expect(await textOf(a)).toBe(await textOf(b));
  },
  120 * 1000
);

run(
  "a journal shared with another account: read, write, removal",
  async () => {
    const hex = Math.random().toString(36).slice(2, 10);
    const ownerEmail = `owner${hex}@example.com`;
    const memberEmail = `member${hex}@example.com`;
    const password = "correct horse battery staple";

    // Accounts are e-mail addresses
    const x = await device();
    await expect(
      x.appoSync.signup("plainname" + hex, password)
    ).rejects.toThrow();

    const a = await device();
    await a.appoSync.signup(ownerEmail, password);
    await a.notes.add({ title: "Shared entry", content: content("for both") });
    await a.sync({ type: "full" });

    const b = await device();
    await b.appoSync.signup(memberEmail, password);
    await b.sync({ type: "full" });

    // The owner finds the member and sees the same code as the member
    const found = await a.appoSync.findAccount(memberEmail);
    expect(found.code).toBe(await b.appoSync.mySecurityCode());
    await a.appoSync.shareJournal(found, "read", "Diario");
    expect(
      (await a.appoSync.listMembers()).map((m) => [m.email, m.role, m.status])
    ).toEqual([[memberEmail, "read", "pending"]]);

    // The member gets an invite with the owner's code, and accepts it
    const [invite] = await b.appoSync.listShares();
    expect([invite.owner, invite.name, invite.status, invite.role]).toEqual([
      ownerEmail,
      "Diario",
      "pending",
      "read"
    ]);
    expect(invite.ownerCode).toBe(await a.appoSync.mySecurityCode());
    await b.appoSync.acceptShare(invite.owner, invite.space);

    // A new local journal on the member's device opens the shared one
    const [accepted] = await b.appoSync.listShares();
    const m = await device();
    await m.appoSync.importSession(await b.appoSync.sharedSession(accepted));
    await m.sync({ type: "full" });
    const titles = async (db: Database) =>
      (await db.notes.all.items()).map((n) => n.title).sort();
    expect(await titles(m)).toEqual(["Shared entry"]);

    // Read only: the member's note does not reach the owner
    await m.notes.add({ title: "Member try" });
    await m.sync({ type: "full" });
    await a.sync({ type: "full" });
    expect(await titles(a)).toEqual(["Shared entry"]);

    // With write access it does
    await a.appoSync.shareJournal(found, "write", "Diario");
    await m.sync({ type: "full" });
    await a.sync({ type: "full" });
    expect(await titles(a)).toEqual(["Member try", "Shared entry"]);

    // Another device of the owner still works after the journal got its key
    const a2 = await device();
    await a2.appoSync.login(ownerEmail, password);
    await a2.sync({ type: "full" });
    expect(await titles(a2)).toEqual(["Member try", "Shared entry"]);

    // Removed: no more access, and the owner's devices keep working
    await a.appoSync.removeMember(memberEmail, "Diario");
    await expect(m.sync({ type: "full" })).rejects.toThrow();
    await a.notes.add({ title: "After removal" });
    await a.sync({ type: "full" });
    await a2.sync({ type: "full" });
    expect(await titles(a2)).toEqual([
      "After removal",
      "Member try",
      "Shared entry"
    ]);
  },
  180 * 1000
);
