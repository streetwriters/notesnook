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

// @vitest-environment node

import { openAsBlob } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, expect, test, vi } from "vitest";
import { isSandboxedFile } from "../src/utils/sandboxed-file";

const isFlatpak = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock("../src/common/desktop-bridge", () => ({
  desktop: { integration: { isFlatpak: { query: isFlatpak } } }
}));

beforeEach(() => {
  isFlatpak.mockReset();
});

// A file whose path no longer exists: like a host path the Flatpak sandbox
// can't see, it reports size 0 and fails to read.
async function missingFile(name = "hello.txt") {
  const dir = await mkdtemp(join(tmpdir(), "sandboxed-file-"));
  const path = join(dir, name);
  await writeFile(path, "");
  const blob = await openAsBlob(path);
  await rm(dir, { recursive: true });
  return new File([blob], name);
}

test("flags an unreadable 0-byte file under Flatpak", async () => {
  isFlatpak.mockResolvedValue(true);
  expect(await isSandboxedFile(await missingFile())).toBe(true);
});

test("still checks the file when the desktop app fails to answer", async () => {
  isFlatpak.mockRejectedValue(new Error("ipc closed"));
  expect(await isSandboxedFile(await missingFile())).toBe(true);
});

test("a readable empty file is not flagged under Flatpak", async () => {
  isFlatpak.mockResolvedValue(true);
  expect(await isSandboxedFile(new File([], "empty.txt"))).toBe(false);
});

test("a non-empty file is not flagged and is not read", async () => {
  isFlatpak.mockResolvedValue(true);
  expect(await isSandboxedFile(new File(["hello"], "hello.txt"))).toBe(false);
  expect(isFlatpak).not.toHaveBeenCalled();
});

test("outside Flatpak nothing is flagged and the file is not read", async () => {
  isFlatpak.mockResolvedValue(false);
  expect(await isSandboxedFile(await missingFile())).toBe(false);
});
