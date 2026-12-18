import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const stub = (name: string) =>
  fileURLToPath(new URL(`./__tests__/__stubs__/${name}.ts`, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@notesnook/core": stub("core"),
      "@notesnook/intl": stub("intl")
    }
  }
});
