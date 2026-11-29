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

import { beforeEach, describe, expect, test, vi } from "vitest";

const store = new Map<string, string>();

vi.mock("react-native-mmkv-storage", () => ({
  MMKVLoader: class {
    withInstanceID() {
      return this;
    }
    disableIndexing() {
      return this;
    }
    initialize() {
      return {
        setString: (key: string, value: string) => store.set(key, value),
        getString: (key: string) => store.get(key),
        removeItem: (key: string) => store.delete(key),
        clearStore: () => store.clear(),
        indexer: { getKeys: async () => [...store.keys()] }
      };
    }
  }
}));

async function load() {
  vi.resetModules();
  const { config } = await import("./config");
  // The keys are read once, asynchronously, at start-up.
  await new Promise((resolve) => setTimeout(resolve, 0));
  return config;
}

beforeEach(() => store.clear());

describe("config.has", () => {
  test("finds keys written in an earlier session", async () => {
    store.set("0.1:highlights", "true");
    const config = await load();
    expect(config.has((key) => key.endsWith(":highlights"))).toBe(true);
    expect(config.has((key) => key.endsWith(":nothing"))).toBe(false);
  });

  test("follows set, remove and clear", async () => {
    const config = await load();
    config.set("a:highlights", true);
    expect(config.has((key) => key.endsWith(":highlights"))).toBe(true);
    config.remove("a:highlights");
    expect(config.has((key) => key.endsWith(":highlights"))).toBe(false);
    config.set("b:highlights", true);
    config.clear();
    expect(config.has((key) => key.endsWith(":highlights"))).toBe(false);
  });

  test("logout keeps only the kept keys", async () => {
    const config = await load();
    config.set("x:highlights", true);
    config.set("colorScheme", "dark");
    config.logout();
    expect(config.has((key) => key === "colorScheme")).toBe(true);
    expect(config.has((key) => key === "x:highlights")).toBe(false);
  });
});
