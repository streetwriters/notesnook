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

import { beforeEach, expect, test, vi } from "vitest";

// The desktop app's answer to "are we in Flatpak?". `undefined` bridge is the
// web app.
const bridge = vi.hoisted(() => ({
  desktop: undefined as
    | { integration: { isFlatpak: { query: () => Promise<boolean> } } }
    | undefined
}));
vi.mock("../src/common/desktop-bridge", () => ({
  get desktop() {
    return bridge.desktop;
  }
}));

function runningIn(env: "flatpak" | "desktop" | "web") {
  const query = vi.fn(async () => env === "flatpak");
  bridge.desktop =
    env === "web" ? undefined : { integration: { isFlatpak: { query } } };
  return query;
}

// The Flatpak answer is cached per module, so each test gets a fresh copy.
async function load() {
  return await import("../src/utils/sandboxed-file");
}
beforeEach(() => {
  vi.resetModules();
});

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
  runningIn("flatpak");
  const { getSandboxReadError } = await load();
  expect(await getSandboxReadError(droppedHostFile())).toBeDefined();
});

test("asks the desktop app once and reuses the answer", async () => {
  const query = runningIn("flatpak");
  const { getSandboxReadError } = await load();
  await getSandboxReadError(droppedHostFile());
  await getSandboxReadError(droppedHostFile());
  expect(query).toHaveBeenCalledTimes(1);
});

test("still checks the file when the desktop app fails to answer", async () => {
  const query = runningIn("desktop");
  query.mockRejectedValueOnce(new Error("ipc closed"));
  const { getSandboxReadError } = await load();
  expect(await getSandboxReadError(droppedHostFile())).toBeDefined();
  // Asked again, and this time the answer (not Flatpak) is used.
  expect(await getSandboxReadError(droppedHostFile())).toBeUndefined();
  expect(query).toHaveBeenCalledTimes(2);
});

test("a readable empty file is not flagged under Flatpak", async () => {
  runningIn("flatpak");
  const { getSandboxReadError } = await load();
  expect(await getSandboxReadError(new File([], "empty.txt"))).toBeUndefined();
});

test("a non-empty file is not flagged and is not read", async () => {
  runningIn("flatpak");
  const { getSandboxReadError } = await load();
  const file = new File(["hello"], "hello.txt");
  const read = vi.spyOn(file, "arrayBuffer");
  expect(await getSandboxReadError(file)).toBeUndefined();
  expect(read).not.toHaveBeenCalled();
});

test("outside Flatpak nothing is flagged and the file is not read", async () => {
  runningIn("desktop");
  const { getSandboxReadError } = await load();
  const file = droppedHostFile();
  expect(await getSandboxReadError(file)).toBeUndefined();
  expect(file.arrayBuffer).not.toHaveBeenCalled();
});

test("in the web app nothing is flagged and the file is not read", async () => {
  runningIn("web");
  const { getSandboxReadError } = await load();
  const file = droppedHostFile();
  expect(await getSandboxReadError(file)).toBeUndefined();
  expect(file.arrayBuffer).not.toHaveBeenCalled();
});

test("message names the file and points to the attach menu", async () => {
  runningIn("flatpak");
  const { getSandboxReadError } = await load();
  const message = await getSandboxReadError(droppedHostFile("report.pdf"));
  expect(message).toContain('"report.pdf"');
  expect(message).toContain("Attachment");
  expect(message).not.toMatch(/larger than|plan/i);
});

test("a non-empty file never asks the desktop app", async () => {
  const query = runningIn("flatpak");
  const { getSandboxReadError } = await load();
  await getSandboxReadError(new File(["hello"], "hello.txt"));
  expect(query).not.toHaveBeenCalled();
});
