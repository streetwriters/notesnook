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
 * The editor contract suite: what the shell asks of an editor engine
 * (`packages/ui/src/kit/contracts/editor.ts`), written once as cases over an
 * `EditorDriver`. Web (`web/__e2e__/editor-contract.test.ts`, Tiptap) and
 * desktop (`desktop/desktop/e2e/editor-contract.e2e.ts`, the native editor)
 * each implement the driver and register the same cases, so both engines are
 * held to one list of behaviour. This file has no DOM and no runner imports.
 *
 * A driver says which abilities it has. A case that needs an ability the
 * driver lacks is reported as skipped with the reason, never passed: the
 * native editor's body cannot be typed into or read through the test driver
 * yet, so desktop covers the cases that start from a seeded note.
 */

export type Ability = "typeBody" | "undo" | "search" | "toc" | "attach";

/** A note both drivers can open: web types `typed`, desktop seeds `html`. */
/** A block of typed text: a paragraph, or a heading of the given level. */
export type Block = { text: string; heading?: 1 | 2 };

export type ContractNote = {
  title: string;
  /** What web types into the body, block by block. */
  typed: Block[];
  /** The same note as the HTML a saved note holds; desktop seeds it. */
  html: string;
  words: number;
  headings: string[];
};

export const PLAIN_NOTE: ContractNote = {
  title: "Contract plain",
  typed: [{ text: "apple banana apple cherry" }],
  html: "<p>apple banana apple cherry</p>",
  words: 4,
  headings: []
};

export const HEADINGS_NOTE: ContractNote = {
  title: "Contract headings",
  typed: [
    { text: "Intro", heading: 1 },
    { text: "first words" },
    { text: "Details", heading: 2 },
    { text: "second words" }
  ],
  html: "<h1>Intro</h1><p>first words</p><h2>Details</h2><p>second words</p>",
  words: 6,
  headings: ["Intro", "Details"]
};

export const CONTRACT_NOTES = [PLAIN_NOTE, HEADINGS_NOTE];

export interface EditorDriver {
  /** Why an ability is missing; absent means the driver has it. */
  missing(ability: Ability): string | undefined;
  /** Opens the note in the editor (web creates it, desktop opens the seeded one). */
  openNote(note: ContractNote): Promise<void>;
  title(): Promise<string>;
  /** The footer's word count. */
  wordCount(): Promise<number>;
  /** Waits for the footer's word count to settle on `words`. */
  waitForWords(words: number): Promise<void>;
  typeBody?(text: string | Block[]): Promise<void>;
  undo?(): Promise<void>;
  redo?(): Promise<void>;
  /** Reloads the app and opens the same note again. */
  reopen?(): Promise<void>;
  /** Searches the open note and returns how many matches it highlights. */
  search?(term: string): Promise<number>;
  /** The table of contents panel's headings, in order. */
  headings?(): Promise<string[]>;
  /** Attaches a small image and returns how many images the note shows. */
  attachImage?(): Promise<number>;
}

export type ContractCase = {
  name: string;
  needs: Ability[];
  run(driver: EditorDriver, equal: (actual: unknown, expected: unknown) => void): Promise<void>;
};

const required = <T>(method: T | undefined, name: string): T => {
  if (!method) throw new Error(`the driver declares it can, but has no ${name}`);
  return method;
};

export const EDITOR_CONTRACT: ContractCase[] = [
  {
    name: "load: a saved note opens with its title and its words counted",
    needs: [],
    async run(driver, equal) {
      await driver.openNote(PLAIN_NOTE);
      equal(await driver.title(), PLAIN_NOTE.title);
      await driver.waitForWords(PLAIN_NOTE.words);
    }
  },
  {
    name: "edit: typing in the body is counted",
    needs: ["typeBody"],
    async run(driver, equal) {
      await driver.openNote({ ...PLAIN_NOTE, typed: [], html: "<p></p>" });
      await required(driver.typeBody, "typeBody")("one two three");
      await driver.waitForWords(3);
      equal(await driver.wordCount(), 3);
    }
  },
  {
    name: "save: an edit is still there after the app reloads",
    needs: ["typeBody"],
    async run(driver, equal) {
      await driver.openNote(PLAIN_NOTE);
      await required(driver.typeBody, "typeBody")(" extra");
      await driver.waitForWords(PLAIN_NOTE.words + 1);
      await required(driver.reopen, "reopen")();
      equal(await driver.title(), PLAIN_NOTE.title);
      await driver.waitForWords(PLAIN_NOTE.words + 1);
    }
  },
  {
    name: "undo: undo removes the typing and redo brings it back",
    needs: ["typeBody", "undo"],
    async run(driver) {
      await driver.openNote({ ...PLAIN_NOTE, typed: [], html: "<p></p>" });
      await required(driver.typeBody, "typeBody")("one two");
      await driver.waitForWords(2);
      await required(driver.undo, "undo")();
      await driver.waitForWords(0);
      await required(driver.redo, "redo")();
      await driver.waitForWords(2);
    }
  },
  {
    name: "search: every match of the term is found",
    needs: ["search"],
    async run(driver, equal) {
      await driver.openNote(PLAIN_NOTE);
      equal(await required(driver.search, "search")("apple"), 2);
    }
  },
  {
    name: "toc: the headings of the note are listed in order",
    needs: ["toc"],
    async run(driver, equal) {
      await driver.openNote(HEADINGS_NOTE);
      equal(await required(driver.headings, "headings")(), HEADINGS_NOTE.headings);
    }
  },
  {
    name: "attach: an attached image is shown in the note",
    needs: ["attach"],
    async run(driver, equal) {
      await driver.openNote(PLAIN_NOTE);
      equal(await required(driver.attachImage, "attachImage")(), 1);
    }
  }
];

/** The reason a case is skipped for this driver, or undefined when it runs. */
export function skipReason(driver: EditorDriver, testCase: ContractCase) {
  for (const ability of testCase.needs) {
    const reason = driver.missing(ability);
    if (reason) return `${ability}: ${reason}`;
  }
}
