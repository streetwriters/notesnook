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

import type { RefObject } from "react";
import type { Theme } from "@notesnook/theme";
import type { UIElement } from "./elements";
import type { ColorToken, ColorValue, SxProp } from "./style";

export declare function useThemeUI(): { theme: Theme };
export declare function alpha(color: ColorValue, amount: number): ColorValue;
/**
 * `@notesnook/theme`'s button look (colours, font, radius, padding and the
 * hover and pressed states) as an `sx`, for an element that is not a `Button`.
 */
export declare function createButtonVariant(
  background?: ColorValue,
  color?: ColorValue,
  states?: { hover?: SxProp; active?: SxProp }
): SxProp;
export declare function useMediaQuery(query: string): boolean;
export declare function matchMediaQuery(query: string): boolean;
export declare function useWindowSize(): { width: number; height: number };
/**
 * The scroll container (a `ScrollContainer`) an element sits in, once it is
 * laid out, or `undefined` where it sits in none. A list draws its rows in it
 * instead of scrolling by itself.
 */
export declare function useScrollParent(
  ref: RefObject<UIElement | null>
): UIElement | undefined;
/**
 * Keeps scroll containers scrolled together, by the share of their scrollable
 * height. Spread `pane(key)` on each `ScrollContainer` of the group.
 */
export declare function useScrollSync(): (key: string) => {
  ref: (element: UIElement | null) => void;
  onScroll: () => void;
};
export declare function getPointerPosition(): { x: number; y: number };
export declare function useThemeColor(token: ColorToken): string;
export declare function formatShortcut(keys: string): string;
