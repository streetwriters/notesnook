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

import { describe, expect, test, vi } from "vitest";

// @notesnook/core and @notesnook/intl are aliased to stubs in vitest.config.ts
vi.mock("../src/database.js", () => ({
  database: {
    user: {
      getUser: async () => ({
        subscription: { plan: 1 }, // Essential: 100MB file size, 1GB storage
        storageUsed: 2 * 1024 * 1024 * 1024 // over the storage limit
      })
    }
  }
}));

import {
  areFeaturesAvailable,
  isFeatureAvailable
} from "../src/utils/is-feature-available.js";

const MB = 1024 * 1024;

// Both functions must behave identically.
const checkers = {
  isFeatureAvailable: (id: "fileSize" | "storage", value?: number) =>
    isFeatureAvailable(id, value).then((r) => r.isAllowed),
  areFeaturesAvailable: (id: "fileSize" | "storage", value?: number) =>
    areFeaturesAvailable([id], value === undefined ? [] : [value]).then(
      (r) => r[id].isAllowed
    )
};

describe.each(Object.entries(checkers))("%s", (_, check) => {
  test.each([
    [0, true],
    [5, true],
    [200 * MB, false]
  ])("fileSize of %i bytes -> allowed: %s", async (size, allowed) => {
    expect(await check("fileSize", size)).toBe(allowed);
  });

  test("missing value without used() is refused", async () => {
    expect(await check("fileSize")).toBe(false);
  });

  test("missing value falls back to used()", async () => {
    expect(await check("storage")).toBe(false);
  });
});
