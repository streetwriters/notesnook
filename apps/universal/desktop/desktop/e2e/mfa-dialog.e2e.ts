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

import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type DesktopApp } from "@react-native-gpui/testing";
import { count, settle, start, texts } from "./dialogs";

let app: DesktopApp;

beforeAll(async () => {
  app = await start({ openMultifactorDialog: { primaryMethod: "app" } });
});

afterAll(async () => {
  await app.close();
});

describe("two-factor fallback dialog", () => {
  test("lists the methods other than the primary one", async () => {
    await settle(async () => expect(await count(app, "dialog")).toBe(1));
    expect(await texts(app, "dialog-title")).toContain(
      "Add 2FA fallback method"
    );
    expect(await app.getByText("Setup using SMS").count()).toBeGreaterThan(0);
    expect(await app.getByText("Setup using email").count()).toBeGreaterThan(0);
    expect(await app.getByText("Setup using an Authenticator app").count()).toBe(
      0
    );
  });

  test("continuing with email opens its setup step with the code prompt", async () => {
    await app.getByText("Setup using email").click();
    await app.getByText("Continue", { exact: true }).click();
    await settle(async () =>
      expect(await texts(app, "dialog-title")).toContain("Setup using email")
    );
    await settle(async () =>
      expect(await app.getByText("Enter 6 digit code").count()).toBeGreaterThan(
        0
      )
    );
  });
});
