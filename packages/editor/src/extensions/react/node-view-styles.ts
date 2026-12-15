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

import createCache from "@emotion/cache";
import { serializeStyles } from "@emotion/serialize";
import { css, Theme as ThemeUITheme, ThemeUIStyleObject } from "@theme-ui/css";
import {
  StaticColors,
  ThemeDefinition,
  ThemeFactory,
  ThemeLight,
  useThemeEngineStore,
  VariantsWithStaticColors
} from "@notesnook/theme";

export type NodeViewStyles = string | ((theme: ThemeDefinition) => string);

const isBrowser = typeof document !== "undefined";
const cache = createCache({ key: "nn-node-view" });
const sxCache = createCache({ key: "nn-node-view-sx" });
const registeredStyles = new Map<string, NodeViewStyles>();

if (isBrowser)
  useThemeEngineStore.subscribe((state, prev) => {
    if (state.theme === prev.theme) return;
    cache.sheet.flush();
    for (const styles of registeredStyles.values()) insertStyles(styles);
  });

export function registerNodeViewStyles(id: string, styles: NodeViewStyles) {
  if (!isBrowser || registeredStyles.has(id)) return;
  registeredStyles.set(id, styles);
  insertStyles(styles);
}

function insertStyles(styles: NodeViewStyles) {
  const { theme } = useThemeEngineStore.getState();
  const css = typeof styles === "function" ? styles(theme) : styles;
  cache.insert("", serializeStyles([css]), cache.sheet, false);
}

let sxTheme: ThemeUITheme | undefined;

export function sxToClassName(sx: ThemeUIStyleObject) {
  sxTheme ??= createSxTheme();
  const serialized = serializeStyles([css(sx)(sxTheme) as never]);
  const className = `${sxCache.key}-${serialized.name}`;
  sxCache.insert(`.${className}.${className}`, serialized, sxCache.sheet, true);
  return className;
}

function createSxTheme() {
  const scope: Record<string, Record<string, string>> = {};
  for (const [variantKey, variant] of Object.entries(ThemeLight.scopes.base)) {
    scope[variantKey] = {};
    for (const colorKey of Object.keys(variant || {}))
      scope[variantKey][colorKey] = `var(--${colorKey}${
        variantKey === "primary" ? "" : `-${variantKey}`
      })`;
  }
  return ThemeFactory.construct({
    scope: { ...scope, static: StaticColors } as VariantsWithStaticColors,
    colorScheme: "light"
  }) as ThemeUITheme;
}
