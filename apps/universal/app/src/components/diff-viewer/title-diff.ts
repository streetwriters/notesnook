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

import { diff } from "diffblazer";
import { escapeUTF8 } from "entities";
import { Parser } from "htmlparser2";

export type TitleSegment = {
  text: string;
  change?: "inserted" | "deleted";
};

/**
 * The change from `oldTitle` to `newTitle` as runs of plain text, each kept,
 * inserted or deleted. diffblazer diffs HTML, so the titles go in escaped and
 * its `<ins>`/`<del>` markup is read back here instead of being rendered as
 * HTML.
 */
export function diffTitle(oldTitle: string, newTitle: string): TitleSegment[] {
  const html = diff(escapeUTF8(oldTitle), escapeUTF8(newTitle));
  const segments: TitleSegment[] = [];
  let change: TitleSegment["change"];

  const parser = new Parser(
    {
      onopentag(name) {
        if (name === "ins") change = "inserted";
        else if (name === "del") change = "deleted";
      },
      onclosetag(name) {
        if (name === "ins" || name === "del") change = undefined;
      },
      ontext(text) {
        const last = segments[segments.length - 1];
        if (last && last.change === change) last.text += text;
        else segments.push(change ? { text, change } : { text });
      }
    },
    { decodeEntities: true }
  );
  parser.write(html);
  parser.end();
  return segments.map((s) => ({ ...s, text: s.text.replace(/ /g, " ") }));
}
