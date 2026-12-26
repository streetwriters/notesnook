// Run against an isolated local Appojournal server with APPO_TEST_URL set.
// Install Playwright WebKit first with the app's Playwright CLI.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
const { webkit, devices } = require("@playwright/test");
const browser = await webkit.launch();
const page = await browser.newPage({
  ...devices["iPhone 13"],
  locale: "it-IT",
  serviceWorkers: "block"
});
const url = process.env.APPO_TEST_URL || "http://127.0.0.1:4179/";

async function checkHeader(title) {
  const editor = page.locator(".mobile-editor-pane.pane-active");
  await editor.locator('.editorTitle').waitFor();
  await page.waitForFunction((expected) => {
    const title = document.querySelector(
      '.mobile-editor-pane.pane-active .editorTitle'
    );
    return title?.value === expected;
  }, title);
  await page.waitForTimeout(500);
  const box = await page.locator('[role="banner"]').boundingBox();
  const version = await page.locator("#appo-version").innerText();
  const viewport = await page.evaluate(() => ({
    height: window.visualViewport?.height || window.innerHeight,
    scrollY: window.scrollY,
    editorFocused: !!document.activeElement?.closest(".ProseMirror")
  }));
  assert.match(version, /Appojournal v\d+\.\d+/);
  assert.ok(box && box.y >= 0 && box.y + box.height <= viewport.height,
    `Intestazione fuori dallo schermo: ${JSON.stringify({ box, viewport })}`);
  assert.equal(viewport.scrollY, 0, "La pagina non deve scorrere");
  assert.equal(viewport.editorFocused, false, "Nessun focus automatico sull'editor");
}

async function addNote(title) {
  await page.getByRole("button", { name: "+ Nota", exact: true }).click();
  const input = page.getByLabel("Nome della nuova nota");
  await input.fill(title);
  await input.press("Enter");
  await checkHeader(title);
}

try {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.getByText("Altre opzioni", { exact: true }).click({ timeout: 90000 });
  await page.getByText("Crea quaderno locale", { exact: true }).click();
  await page.locator("#new-passphrase").fill("Local-test-only-2026!");
  await page.locator("#confirm-passphrase").fill("Local-test-only-2026!");
  await page.getByRole("button", { name: "Lock my journal" }).click();
  await page.locator("#journal-name").fill("Collaudo iPhone", { timeout: 90000 });
  await page.getByRole("button", { name: "Continue" }).click();
  await addNote("Prima nota");
  await page.getByRole("button", { name: "Apri albero delle note" }).click();
  await addNote("Seconda nota");
  await page.getByRole("button", { name: "Apri albero delle note" }).click();
  await page.getByText("Prima nota", { exact: true }).first().click();
  await checkHeader("Prima nota");
  await page.setViewportSize({ width: 320, height: 568 });
  await checkHeader("Prima nota");
  const share = page.getByRole("button", { name: "Condividi nota", exact: true });
  await share.click();
  const dialog = page.getByRole("dialog", { name: "Condividi la nota" });
  await dialog.waitFor();
  await dialog.getByLabel("Testo da condividere, modificabile").fill("Testo di collaudo");
  await dialog.getByLabel("Formato").selectOption("image");
  await dialog.getByAltText("Anteprima della scheda PNG").waitFor();
  assert.ok(await dialog.getByRole("button", { name: "Scarica" }).isEnabled());
  await dialog.getByLabel("Formato").selectOption("markdown");
  assert.match(await dialog.getByLabel("Anteprima del file").inputValue(), /Testo di collaudo/);
  await dialog.getByRole("button", { name: "Chiudi" }).click();
  await checkHeader("Prima nota");
  await page.setViewportSize({ width: 956, height: 440 });
  await checkHeader("Prima nota");
  console.log("WebKit iPhone: intestazione visibile all'apertura, riapertura e rotazione.");
} catch (error) {
  console.error("Titoli editor", await page.locator('.editorTitle').evaluateAll((els) => els.map((el) => ({ value: el.value, pane: el.closest(".mobile-editor-pane")?.className }))));
  console.error("Pagina", (await page.locator("body").innerText()).slice(0, 1800));
  throw error;
} finally {
  await browser.close();
}
