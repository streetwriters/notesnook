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

import { AppModel } from "./models/app.model";
import { test, expect, Page } from "@nn/test";
import type { Editor } from "@notesnook/editor";

const CONTENT = `<ul class="checklist">
  <li class="checked"><p>Done task</p></li>
  <li><p>Open task</p><ul class="checklist"><li><p>Nested task</p></li></ul></li>
</ul>
<pre class="language-javascript"><code>function hello() {
  return "world";
}</code></pre>
<table><tbody>
<tr><td><p>a1</p></td><td><p>b1</p></td></tr>
<tr><td><p>a2</p></td><td><p>b2</p></td></tr>
</tbody></table>
<p>end</p>`;

async function createNoteWithNodeViews(page: Page) {
  await page.exposeBinding("isPro", () => true);
  const app = new AppModel(page);
  await app.goto();
  const notes = await app.goToNotes();
  await notes.newNote();
  await notes.editor.pasteHTML(CONTENT);
  return { app, editor: notes.editor };
}

test("pressing enter at the end of a task item should create a new task item", async ({
  page
}) => {
  const { editor } = await createNoteWithNodeViews(page);
  const openTask = editor.content.locator("p", { hasText: /^Open task$/ });

  await openTask.click();
  await expect
    .poll(() =>
      editor.content.evaluate((element) => {
        const { $from } = (element as HTMLElement & { editor: Editor }).editor
          .state.selection;
        return $from.parentOffset === $from.parent.content.size
          ? $from.parent.textContent
          : "";
      })
    )
    .toBe("Open task");
  await page.keyboard.press("Enter");
  await page.keyboard.type("New task");

  const taskItem = (text: string) =>
    editor.content
      .locator("li")
      .filter({ has: page.locator("p", { hasText: new RegExp(`^${text}$`) }) });
  await expect(taskItem("New task")).toContainText("Nested task");
  await expect(taskItem("Open task")).not.toContainText("Nested task");
});

test("checking a task item should strike it through and update the task list stats", async ({
  page
}) => {
  const { editor } = await createNoteWithNodeViews(page);
  const openTask = editor.content.locator("p", { hasText: /^Open task$/ });
  const stats = editor.content.getByText(/^\d+\/\d+$/);

  await expect(stats).toHaveText("1/3");
  const box = await openTask.boundingBox();
  if (!box) throw new Error("Task item is not visible.");
  await page.mouse.click(box.x - 15, box.y + box.height / 2);

  await expect(openTask).toHaveCSS("text-decoration-line", "line-through");
  await expect(stats).toHaveText("3/3");
});

test("dragging a column's resize handle should resize the column", async ({
  page
}) => {
  const { editor } = await createNoteWithNodeViews(page);
  const cell = editor.content.locator("td", { hasText: "a1" });
  await cell.click();
  const width = (await cell.boundingBox())?.width || 0;

  const handle = cell.locator(".column-resize-handle");
  await handle.hover();
  const box = await handle.boundingBox();
  if (!box) throw new Error("Column resize handle is not visible.");
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + box.height / 2, { steps: 10 });
  await page.mouse.up();

  await expect
    .poll(async () => (await cell.boundingBox())?.width || 0)
    .toBeGreaterThan(width + 50);
  await expect(
    editor.content.locator("table colgroup col").first()
  ).toHaveAttribute("style", /width: \d+px/);
});

test("code block should follow the theme when it changes", async ({ page }) => {
  const { app, editor } = await createNoteWithNodeViews(page);
  const keyword = page.locator(".ProseMirror pre .token.keyword").first();
  await expect(editor.content.getByText("JavaScript")).toBeVisible();
  const lightColor = await keyword.evaluate((e) => getComputedStyle(e).color);

  await app.toggleTheme();

  await expect
    .poll(() => keyword.evaluate((e) => getComputedStyle(e).color), {
      message: `keyword color should change from ${lightColor}`
    })
    .not.toBe(lightColor);
});
