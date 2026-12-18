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
        subscription: { plan: 1 }, // ESSENTIAL
        // 2GB used: over the Essential storage limit of 1GB
        storageUsed: 2 * 1024 * 1024 * 1024
      })
    }
  }
}));

import {
  areFeaturesAvailable,
  isFeatureAvailable
} from "../src/utils/is-feature-available.js";

const MB = 1024 * 1024;

describe("isFeatureAvailable", () => {
  test("fileSize of 0 bytes is allowed", async () => {
    expect((await isFeatureAvailable("fileSize", 0)).isAllowed).toBe(true);
  });

  test("fileSize of 5 bytes is allowed, 200MB is refused", async () => {
    expect((await isFeatureAvailable("fileSize", 5)).isAllowed).toBe(true);
    expect((await isFeatureAvailable("fileSize", 200 * MB)).isAllowed).toBe(
      false
    );
  });

  test("missing value without used() stays refused", async () => {
    expect((await isFeatureAvailable("fileSize")).isAllowed).toBe(false);
  });

  test("feature with used() and no value is judged on current usage", async () => {
    // 2GB used > 1GB limit
    expect((await isFeatureAvailable("storage")).isAllowed).toBe(false);
  });
});

describe("areFeaturesAvailable", () => {
  test("fileSize of 0 bytes is allowed", async () => {
    const result = await areFeaturesAvailable(["fileSize"], [0]);
    expect(result.fileSize.isAllowed).toBe(true);
  });

  test("fileSize 5 bytes allowed, 200MB refused", async () => {
    expect(
      (await areFeaturesAvailable(["fileSize"], [5])).fileSize.isAllowed
    ).toBe(true);
    expect(
      (await areFeaturesAvailable(["fileSize"], [200 * MB])).fileSize.isAllowed
    ).toBe(false);
  });

  test("feature with used() and no value is judged on current usage", async () => {
    expect((await areFeaturesAvailable(["storage"])).storage.isAllowed).toBe(
      false
    );
  });
});
