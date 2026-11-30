import { describe, expect, it } from "vitest";
import XXH from "xxhashjs";

// The desktop crypto's `xxh64Stream` hashes chunks with xxhashjs's incremental
// hasher: it must give the one-shot hash of the same bytes.
describe("xxh64 over chunks", () => {
  it("matches the one-shot hash", () => {
    const bytes = new Uint8Array(1000).map((_, i) => (i * 7) % 256);
    const whole = XXH.h64(bytes.buffer as ArrayBuffer, 0).toString(16);
    const hasher = XXH.h64(0);
    for (let i = 0; i < bytes.length; i += 333)
      hasher.update(bytes.slice(i, i + 333).buffer as ArrayBuffer);
    expect(hasher.digest().toString(16)).toBe(whole);
  });
});
