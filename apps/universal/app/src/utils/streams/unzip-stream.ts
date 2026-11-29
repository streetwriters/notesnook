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

import type { PickedFile } from "@platform";
import { Deflate, Inflate } from "./fflate-shim";
import {
  Entry,
  TextWriter,
  Uint8ArrayReader,
  Uint8ArrayWriter,
  ZipReader,
  configure
} from "@zip.js/zip.js";

configure({ Deflate, Inflate });

// A picked file that can stream is streamed (a backup can be larger than
// memory); any other is read whole.
export async function* createUnzipIterator(file: PickedFile) {
  const reader = new ZipReader(
    file.stream ? file.stream() : new Uint8ArrayReader(await file.bytes())
  );
  for await (const entry of reader.getEntriesGenerator()) {
    yield new ZipEntry(entry);
  }
  await reader.close();
}

export class ZipEntry {
  private ts = new TransformStream();
  constructor(public readonly entry: Entry) {}

  stream(): ReadableStream<Uint8Array> {
    this.entry.getData?.(this.ts.writable);
    return this.ts.readable;
  }

  async text(): Promise<string> {
    const writer = new TextWriter("utf-8");
    await this.entry.getData?.(writer);
    return await writer.getData();
  }

  get size() {
    return this.entry.uncompressedSize;
  }

  get name() {
    return this.entry.filename;
  }

  async arrayBuffer(): Promise<ArrayBuffer> {
    const writer = new Uint8ArrayWriter();
    await this.entry.getData?.(writer);
    return (await writer.getData()).buffer as ArrayBuffer;
  }
}
