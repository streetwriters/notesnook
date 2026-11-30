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

import { test, expect, type Page } from "@nn/test";
import { AppModel } from "./models/app.model";
import { getTestId } from "./utils";
import {
  EDITOR_CONTRACT,
  skipReason,
  type ContractNote,
  type EditorDriver
} from "../../app/e2e/editor-contract";

async function webDriver(page: Page): Promise<EditorDriver> {
  const app = new AppModel(page);
  await app.goto();
  const notes = await app.goToNotes();
  const editor = notes.editor;
  let opened: ContractNote | undefined;

  const driver: EditorDriver = {
    missing: (ability) =>
      ability === "attach"
        ? "attaching needs a signed-in account (the app asks to log in)"
        : undefined,
    async openNote(note) {
      opened = note;
      await notes.newNote();
      await editor.setTitle(note.title);
      if (note.typed.length) await driver.typeBody!(note.typed);
      await editor.waitForSaving();
    },
    title: () => editor.getTitle(),
    wordCount: () => editor.getWordCount(),
    async waitForWords(words) {
      await expect
        .poll(() => editor.getWordCount().catch(() => -1))
        .toBe(words);
    },
    async typeBody(text) {
      await editor.editAndWait(async () => {
        await editor.content.focus();
        await page.keyboard.press("ControlOrMeta+End");
        const blocks = typeof text === "string" ? [{ text }] : text;
        for (const [index, block] of blocks.entries()) {
          if (index > 0) await page.keyboard.press("Enter");
          if (block.heading)
            await page.keyboard.press(`ControlOrMeta+Alt+${block.heading}`);
          await editor.content.pressSequentially(block.text);
        }
      });
    },
    async undo() {
      await editor.content.focus();
      await page.keyboard.press("ControlOrMeta+z");
    },
    async redo() {
      await editor.content.focus();
      await page.keyboard.press("ControlOrMeta+Shift+z");
    },
    async reopen() {
      await page.reload();
      const note = await notes.findNote({ title: opened!.title });
      await note!.click();
      await editor.waitForLoading(opened!.title);
    },
    async search(term) {
      await page.locator(getTestId("Search")).click();
      const input = page.locator('input[placeholder="Search"]');
      await input.fill(term);
      await page.waitForTimeout(500);
      return await page.locator(".active .ProseMirror .search-result").count();
    },
    async headings() {
      await page.locator(getTestId("Properties")).click();
      await page.locator(getTestId("properties-tab-toc")).click();
      const items = page.locator(getTestId("toc-item"));
      await items.first().waitFor();
      return (await items.allInnerTexts()).map((text) => text.trim());
    }
  };
  return driver;
}

for (const testCase of EDITOR_CONTRACT) {
  test(`editor contract (Tiptap) - ${testCase.name}`, async ({ page }) => {
    const driver = await webDriver(page);
    const reason = skipReason(driver, testCase);
    test.skip(!!reason, reason);
    await testCase.run(driver, (actual: unknown, expected: unknown) =>
      expect(actual).toEqual(expected)
    );
  });
}
