// Rebuilds the two generated string tables the shared app draws from:
//   app/src/components/icon-svgs.generated.ts   the SVG documents icons.ts names
//   app/src/components/placeholders/illustrations.generated.ts
// The icons themselves are written by hand in app/src/components/icons.ts; this
// only inlines the SVG files they name (shared code can't import them as
// components: Vite's `?react` and Metro don't agree on one way to do it).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const appComponents = path.join(root, "apps/universal/app/src/components");
const source = fs.readFileSync(path.join(appComponents, "icons.ts"), "utf8");
const svgDir = path.join(root, "packages/icons/svgs");

const files = [...new Set([...source.matchAll(/svgs\["([\w-]+)"\]/g)].map((m) => m[1]))].sort();
const svgEntries = files.map((file) => {
  const content = fs
    .readFileSync(path.join(svgDir, `${file}.svg`), "utf8")
    .replace(/\sstyle="[^"]*"/g, "")
    .replace(/\n/g, "");
  return `  ${JSON.stringify(file)}: ${JSON.stringify(content)}`;
});

const header = fs
  .readFileSync(path.join(appComponents, "icon-factory.ts"), "utf8")
  .split("*/")[0]
  .concat("*/\n\n");
fs.writeFileSync(
  path.join(appComponents, "icon-svgs.generated.ts"),
  `${header}export const svgs: Record<string, string> = {\n${svgEntries.join(",\n")}\n};\n`
);
console.log(`${files.length} svg files`);

const assetsDir = path.join(root, "apps/universal/web/src/assets");
const illustrations = fs
  .readdirSync(assetsDir)
  .filter((file) => /^list-pane-empty-.*\.svg$/.test(file))
  .sort()
  .map((file) => {
    const key = file.replace(/^list-pane-empty-/, "").replace(/-view\.svg$/, "");
    return `  ${JSON.stringify(key)}: ${JSON.stringify(
      fs.readFileSync(path.join(assetsDir, file), "utf8").replace(/\n/g, "")
    )}`;
  });
fs.writeFileSync(
  path.join(appComponents, "placeholders/illustrations.generated.ts"),
  `${header}export const illustrations: Record<string, string> = {\n${illustrations.join(",\n")}\n};\n`
);
console.log(`${illustrations.length} illustrations`);

// The two-factor dialog's illustrations (themed through CSS variables).
const mfaIllustrations = ["mfa", "fallback2fa"].map(
  (name) =>
    `  ${JSON.stringify(name)}: ${JSON.stringify(
      fs.readFileSync(path.join(assetsDir, `${name}.svg`), "utf8").replace(/\n/g, "")
    )}`
);
fs.writeFileSync(
  path.join(root, "apps/universal/app/src/dialogs/mfa/illustrations.generated.ts"),
  `${header}export const illustrations: Record<string, string> = {\n${mfaIllustrations.join(",\n")}\n};\n`
);
