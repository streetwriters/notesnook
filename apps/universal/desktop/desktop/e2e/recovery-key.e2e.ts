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

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { type DesktopApp } from "@react-native-gpui/testing";
import { launchApp } from "./launch";

let app: DesktopApp;

beforeAll(async () => {
  app = await launchApp({
    disableAnimations: true,
    timeout: 180000,
    logFile: process.env.RN_GPUI_E2E_LOG,
    initialProps: { screen: "recovery-key" },
    env: {
      RN_GPUI_APP_DATA_DIR: mkdtempSync(path.join(tmpdir(), "notesnook-e2e-"))
    }
  });
  await vi.waitFor(
    async () =>
      expect(
        await app.getByTestId("recovery-key-harness").count()
      ).toBeGreaterThan(0),
    { timeout: 90000, interval: 500 }
  );
});

afterAll(async () => {
  await app.close();
});

test("shows the key and the three actions", async () => {
  expect(await app.getByTestId("recovery-key").textContent()).toContain(
    "AAAA BBBB"
  );
  for (const id of ["copy-qr", "save-qr", "download-key"])
    expect(await app.getByTestId(id).count(), id).toBe(1);
});

test("copying the key to the clipboard", async () => {
  await app.getByText("Copy", { exact: true }).click();
  await vi.waitFor(async () =>
    expect(await app.clipboardText()).toContain("AAAA BBBB")
  );
});

test("copying the QR code confirms with Copied", async () => {
  await app.getByTestId("copy-qr").click();
  await vi.waitFor(
    async () =>
      expect(await app.getByText("Copied").count()).toBeGreaterThan(0),
    { timeout: 15000 }
  );
});
