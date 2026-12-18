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

import { expect, test, vi } from "vitest";
import {
  isUnreadableInSandbox,
  unreadableInSandboxMessage
} from "../src/utils/sandboxed-file";

// What Chromium hands the renderer for a file dropped into the Flatpak from a
// host path the sandbox can't see: size 0, and reading it rejects.
function droppedHostFile(name = "hello.txt") {
  const file = new File([], name, { type: "text/plain" });
  vi.spyOn(file, "arrayBuffer").mockRejectedValue(
    new DOMException(
      "A requested file or directory could not be found at the time an operation was processed.",
      "NotFoundError"
    )
  );
  return file;
}

test("flags an unreadable 0-byte file under Flatpak", async () => {
  expect(await isUnreadableInSandbox(droppedHostFile(), true)).toBe(true);
});

test("a readable empty file is not flagged under Flatpak", async () => {
  const empty = new File([], "empty.txt");
  expect(await isUnreadableInSandbox(empty, true)).toBe(false);
});

test("a non-empty file is not flagged and is not read", async () => {
  const file = new File(["hello"], "hello.txt");
  const read = vi.spyOn(file, "arrayBuffer");
  expect(await isUnreadableInSandbox(file, true)).toBe(false);
  expect(read).not.toHaveBeenCalled();
});

test("outside Flatpak nothing is flagged and the file is not read", async () => {
  const file = droppedHostFile();
  expect(await isUnreadableInSandbox(file, false)).toBe(false);
  expect(file.arrayBuffer).not.toHaveBeenCalled();
});

test("message names the file and points to the attach menu", () => {
  const message = unreadableInSandboxMessage(new File([], "report.pdf"));
  expect(message).toContain('"report.pdf"');
  expect(message).toContain("Attachment");
  expect(message).not.toMatch(/larger than|plan/i);
});
