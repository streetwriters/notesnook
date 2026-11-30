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

import { describe, expect, it, vi } from "vitest";

vi.mock("@react-native-gpui/crypto", () => ({}));

// The desktop crypto's `xxh64Stream` hashes chunks as they are read: it must
// give the same hash as `xxh64` of the same bytes, however they are split.
describe("desktop crypto.xxh64Stream", () => {
  it("matches xxh64 of the whole data, whatever the chunk size", async () => {
    const { crypto } = await import("./crypto");
    const bytes = new Uint8Array(1000).map((_, i) => (i * 7) % 256);
    const whole = await crypto.xxh64(bytes);
    for (const size of [1, 333, 1000, 4096]) {
      const chunks: Uint8Array[] = [];
      for (let i = 0; i < bytes.length; i += size)
        chunks.push(bytes.slice(i, i + size));
      const reader = new ReadableStream<Uint8Array>({
        start(controller) {
          chunks.forEach((chunk) => controller.enqueue(chunk));
          controller.close();
        }
      }).getReader();
      expect(await crypto.xxh64Stream(reader)).toBe(whole);
    }
  });

  it("hashes an empty stream like empty data", async () => {
    const { crypto } = await import("./crypto");
    const reader = new ReadableStream<Uint8Array>({
      start: (controller) => controller.close()
    }).getReader();
    expect(await crypto.xxh64Stream(reader)).toBe(
      await crypto.xxh64(new Uint8Array())
    );
  });
});
