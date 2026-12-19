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
import "isomorphic-fetch";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { existsSync, readFileSync } from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_THEMES = ["default-light", "default-dark"];

const THEMES_DIRECTORY = path.resolve(
  path.join(__dirname, "..", "src", "theme-engine", "themes")
);

const THEME_COMPATIBILITY_VERSION = 1;

/**
 * Appojournal look: Appotree's blue (#20547b) and a light blue-grey sidebar
 * instead of Notesnook's green. Applied on top of the downloaded themes, so
 * running this again is harmless.
 */
const APPO_OVERRIDES = {
  "default-light": {
    name: "Appojournal Light",
    accent: { from: "#008837", to: "#20547b" },
    scopes: {
      base: {
        selected: { background: "#d9ecf9" },
        secondary: { background: "#f3f6f9" }
      },
      navigationMenu: {
        primary: { background: "#e7edf3", hover: "#d9e3ec" },
        secondary: { background: "#dde6ee" },
        selected: { background: "#d0e4f4", hover: "#d9e3ec" }
      },
      statusBar: { primary: { background: "#e7edf3" } },
      contextMenu: { primary: { background: "#f3f6f9" } }
    }
  },
  "default-dark": {
    name: "Appojournal Dark",
    accent: { from: "#008837", to: "#5b9fd6" },
    scopes: {}
  }
};

function applyAppoLook(themeId, theme) {
  const look = APPO_OVERRIDES[themeId];
  if (!look) return theme;
  const { codeBlockCSS, ...rest } = theme;
  const recolored = JSON.parse(
    JSON.stringify(rest).split(look.accent.from).join(look.accent.to)
  );
  recolored.name = look.name;
  // Credit Notesnook (GPL-3.0), but don't present the theme as theirs.
  recolored.description = `The default ${recolored.colorScheme} theme for Appojournal`;
  recolored.homepage = "https://github.com/informaticaetica/appoknox";
  recolored.authors = [
    {
      name: "Appojournal (based on Notesnook by Streetwriters)",
      url: "https://github.com/informaticaetica/appoknox"
    }
  ];
  for (const [scope, variants] of Object.entries(look.scopes)) {
    recolored.scopes[scope] = recolored.scopes[scope] || {};
    for (const [variant, colors] of Object.entries(variants)) {
      recolored.scopes[scope][variant] = {
        ...(recolored.scopes[scope][variant] || {}),
        ...colors
      };
    }
  }
  return { ...recolored, codeBlockCSS };
}

async function main() {
  await mkdir(THEMES_DIRECTORY, { recursive: true });

  for (const themeId of DEFAULT_THEMES) {
    const themePath = path.join(THEMES_DIRECTORY, `${themeId}.json`);
    if (existsSync(themePath)) {
      const theme = JSON.parse(readFileSync(themePath, "utf-8"));
      await writeFile(themePath, JSON.stringify(applyAppoLook(themeId, theme)));
      continue;
    }
    console.log("Getting", themeId);

    const BASE_URL = `https://raw.githubusercontent.com/streetwriters/notesnook-themes/main/themes/${themeId}/v${THEME_COMPATIBILITY_VERSION}`;
    const theme = await fetch(`${BASE_URL}/theme.json`).then((r) => r.json());
    const codeBlockCSS = await fetch(`${BASE_URL}/code-block.css`).then((r) =>
      r.text()
    );
    if (!theme) continue;

    await writeFile(
      path.join(THEMES_DIRECTORY, `${themeId}.json`),
      JSON.stringify(
        applyAppoLook(themeId, { ...theme, $schema: undefined, codeBlockCSS })
      )
    );
  }
}

main();
