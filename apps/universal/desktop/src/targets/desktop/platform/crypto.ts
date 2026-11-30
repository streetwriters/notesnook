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

import "@react-native-gpui/crypto";
import XXH from "xxhashjs";
import type { Crypto } from "../../../../../app/src/platform";

export const crypto: Crypto = {
  get subtle() {
    return globalThis.crypto.subtle as unknown as Crypto["subtle"];
  },
  getRandomValues: (array) => globalThis.crypto.getRandomValues(array as any),
  async xxh64(data) {
    const bytes =
      typeof data === "string" ? new TextEncoder().encode(data) : data;
    const hash = XXH.h64(
      bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      ) as ArrayBuffer,
      0
    );
    return hash.toString(16).padStart(16, "0");
  },
  async xxh64Stream(reader) {
    const hasher = XXH.h64(0);
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { value } = await reader.read();
      if (!value) break;
      hasher.update(
        value.buffer.slice(
          value.byteOffset,
          value.byteOffset + value.byteLength
        ) as ArrayBuffer
      );
    }
    return hasher.digest().toString(16).padStart(16, "0");
  }
};
