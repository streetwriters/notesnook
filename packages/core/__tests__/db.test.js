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

import Constants from "../src/utils/constants.ts";
import { test, expect } from "vitest";
import { createTestDatabase, databaseTest } from "./utils/index.ts";

test("db.host should change HOST", () =>
  databaseTest().then((db) => {
    db.host({ API_HOST: "hello world" });
    expect(Constants.API_HOST).toBe("hello world");
  }));

test("concurrent db.init calls should initialize the database once", async () => {
  const db = createTestDatabase();
  await expect(Promise.all([db.init(), db.init()])).resolves.toBeDefined();
  expect(db.isInitialized).toBe(true);
});
