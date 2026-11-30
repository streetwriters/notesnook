import { afterAll, beforeAll, expect, test } from "vitest";
import { type DesktopApp } from "@react-native-gpui/testing";
import { clickId, clickTitle, count, settle, start } from "./dialogs";
import {
  CONTRACT_NOTES,
  EDITOR_CONTRACT,
  skipReason,
  type Ability,
  type EditorDriver
} from "../../../app/e2e/editor-contract";

// The same cases as web's Tiptap run (web/__e2e__/editor-contract.test.ts),
// here against the native editor. The native body can't be typed into or read
// through the test driver, so the cases that edit are skipped with the reason
// and the ones that start from a seeded note run.

let app: DesktopApp;

beforeAll(async () => {
  const now = Date.now();
  app = await start({
    seedUser: { plan: "pro" },
    seed: CONTRACT_NOTES.map((note, index) => ({
      title: note.title,
      html: note.html,
      dateCreated: now - index * 60000,
      dateEdited: now - index * 60000
    }))
  });
});

afterAll(async () => {
  await app.close();
});

type TreeNode = { testID?: string; text?: string; children?: TreeNode[]; frame?: { y: number } };

// The text of a node is on its children (a label inside a button).
const textIn = (node: TreeNode): string =>
  [node.text ?? "", ...(node.children ?? []).map(textIn)].join("");

async function textsOf(testID: string) {
  const found: TreeNode[] = [];
  const walk = (node: TreeNode) => {
    if (node.testID === testID) found.push(node);
    else (node.children ?? []).forEach(walk);
  };
  walk(await app.tree());
  return found
    .sort((a, b) => (a.frame?.y ?? 0) - (b.frame?.y ?? 0))
    .map((node) => textIn(node).trim());
}

const MISSING: Partial<Record<Ability, string>> = {
  typeBody: "the native editor's body can't be typed into by the test driver",
  undo: "needs typing in the native editor's body",
  search: "the native editor's matches can't be counted by the test driver",
  attach: "attaching needs a signed-in account"
};

const driver: EditorDriver = {
  missing: (ability) =>
    ability === "toc" ? undefined : MISSING[ability] ?? undefined,
  async openNote(note) {
    await clickTitle(app, note.title);
    await settle(async () => {
      const [field] = await app.query("testID", "editor-title", true);
      expect((await app.getProps(field.tag)).text).toBe(note.title);
    });
  },
  async title() {
    const [field] = await app.query("testID", "editor-title", true);
    return (await app.getProps(field.tag)).text ?? "";
  },
  async wordCount() {
    const [text] = await textsOf("editor-word-count");
    return parseInt(text ?? "", 10);
  },
  async waitForWords(words) {
    await settle(async () => expect(await this.wordCount()).toBe(words));
  },
  async headings() {
    await clickId(app, "Properties");
    await clickId(app, "properties-tab-toc");
    await settle(async () =>
      expect(await count(app, "toc-item")).toBeGreaterThan(0)
    );
    return await textsOf("toc-item");
  }
};

for (const testCase of EDITOR_CONTRACT) {
  const reason = skipReason(driver, testCase);
  test.skipIf(!!reason)(
    `editor contract (native) - ${testCase.name}${reason ? ` [skipped: ${reason}]` : ""}`,
    async () => {
      await testCase.run(driver, (actual, expected) =>
        expect(actual).toEqual(expected)
      );
    }
  );
}
