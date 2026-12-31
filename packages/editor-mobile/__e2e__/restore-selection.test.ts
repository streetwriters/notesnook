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

import { expect, Page, test } from "@playwright/test";

async function openNote(page: Page, selection?: { from: number; to: number }) {
  await page.addInitScript(() => {
    window.ReactNativeWebView = { postMessage: () => {} };
  });
  await page.goto("/");
  await page.locator(".ProseMirror").waitFor();

  await page.evaluate((selection) => {
    const tabId = tabStore.getState().currentTab;
    tabStore.setState({ tabs: [{ id: tabId, session: { noteId: "note" } }] });
    document.dispatchEvent(
      new MessageEvent("message", {
        data: JSON.stringify({
          type: "native:html",
          tabId,
          value: {
            data: "<p>First</p><p>Second</p>",
            selection
          }
        })
      })
    );
  }, selection);

  await page.getByText("Second", { exact: true }).waitFor();
}

test("restores the saved caret when opening a note", async ({ page }) => {
  await openNote(page, { from: 11, to: 11 });
  await expect
    .poll(() =>
      page.evaluate(
        () => editors[tabStore.getState().currentTab]?.state.selection.from
      )
    )
    .toBe(11);
});

test("a delayed position update belongs to the note that sent it", async ({
  page
}) => {
  await openNote(page);
  const source = await page.evaluate(() => {
    const tabId = tabStore.getState().currentTab;
    const saved = new Promise<string>((resolve) => {
      window.ReactNativeWebView.postMessage = (data) => {
        const message = JSON.parse(data);
        if (message.type === "editor-events:save-scroll")
          resolve(message.noteId);
      };
    });
    document
      .getElementById("editor-container-scroller")
      ?.dispatchEvent(new Event("scroll"));
    editors[tabId]?.commands.setTextSelection(4);
    tabStore.setState({ tabs: [{ id: tabId, session: { noteId: "other" } }] });
    return saved;
  });
  expect(source).toBe("note");
});
