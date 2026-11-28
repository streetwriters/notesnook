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

import transform from "css-to-react-native";
import type { Declarations } from "../../shared/style/declarations";
import { lineHeightRatio } from "../../shared/style/line-height";
import { parseAnimation, parseTransition } from "../../shared/style/css-motion";

export type { Declarations };

export interface ConvertedStyle {
  style: Record<string, unknown>;
  /**
   * The axis the element scrolls on: `overflow`, `overflowY` or `overflowX`
   * is `scroll`, which the element asks for by name. `auto` only clips, as it
   * always has on desktop: use the kit's ScrollContainer for those.
   */
  scrolls?: "x" | "y";
  numberOfLines?: number;
  selectable?: boolean;
  objectFit?: string;
}

const SHORTHANDS = new Set([
  "border",
  "flex",
  "margin",
  "padding",
  "borderWidth",
  "borderRadius",
  "textDecoration"
]);

const STATE_PROPERTIES = new Set([
  "backgroundColor",
  "color",
  "borderColor",
  "borderTopColor",
  "borderRightColor",
  "borderBottomColor",
  "borderLeftColor",
  "opacity",
  "visibility",
  "boxShadow",
  "transform",
  "outline",
  "outlineColor",
  "outlineWidth",
  "outlineOffset"
]);

const EASINGS: Record<string, string> = {
  linear: "linear",
  ease: "ease",
  "ease-in": "ease-in",
  "ease-out": "ease-out",
  "ease-in-out": "ease-in-out"
};

export interface TransitionInput {
  property: string | string[];
  duration: number;
  delay?: number;
  easing?: string;
}

/** The kit's object, or a CSS `transition` string as apps/universal/web writes it. */
export function convertTransition(transition: TransitionInput | string) {
  const input =
    typeof transition === "string" ? parseTransition(transition) : transition;
  if (!input) return undefined;
  return {
    transitionProperty: input.property,
    transitionDuration: `${input.duration}ms`,
    transitionDelay: `${input.delay ?? 0}ms`,
    transitionTimingFunction: EASINGS[input.easing ?? "ease"] ?? "ease"
  };
}

export interface AnimationInput {
  keyframes: Record<string, Declarations>;
  duration: number;
  delay?: number;
  iterationCount?: number | "infinite";
  easing?: string;
  fillMode?: string;
  direction?: string;
}

/**
 * The kit's object, or a CSS `animation` string naming keyframes registered
 * with `keyframes` or a `<style>` element; undefined when none is registered.
 */
export function convertAnimation(
  animation: AnimationInput | string,
  resolveKeyframe: (frame: Declarations) => Declarations
) {
  const input =
    typeof animation === "string" ? parseAnimation(animation) : animation;
  if (!input) return undefined;
  const animationName: Record<string, Declarations> = {};
  for (const stop in input.keyframes) {
    animationName[stop] = convertStateDeclarations(
      resolveKeyframe(input.keyframes[stop])
    );
  }
  const style: Record<string, unknown> = {
    animationName,
    animationDuration: `${input.duration}ms`,
    animationDelay: `${input.delay ?? 0}ms`,
    animationIterationCount: input.iterationCount ?? 1,
    animationTimingFunction: EASINGS[input.easing ?? "ease"] ?? "ease"
  };
  if (input.fillMode) style.animationFillMode = input.fillMode;
  if (input.direction) style.animationDirection = input.direction;
  return style;
}

const PX = /^(-?\d*\.?\d+)px$/;
// rem and em are multiples of 16px: desktop text has no root or inherited
// font size to scale by.
const REM = /^(-?\d*\.?\d+)r?em$/;
const REM_PX = 16;
const IMPORTANT = /\s*!important$/;
// CSS values desktop has no layout for; the property is left unset.
const UNDRAWABLE =
  /^(?:unset|initial|revert|min-content|max-content|currentcolor)$|(?:calc|min|max|clamp|env)\(/i;
const GRADIENT = /gradient\(/;
const FLEX_ALIGN_KEYS = new Set([
  "alignItems",
  "alignSelf",
  "alignContent",
  "justifyContent"
]);
const LOGICAL: Record<string, Record<string, string>> = {
  flex: { start: "flex-start", end: "flex-end" },
  text: { start: "left", end: "right" }
};
const SIDE_BORDER = /^(?:borderTop|borderRight|borderBottom|borderLeft)$/;
const SIDE_BORDER_VALUE =
  /^(\d+(?:\.\d+)?)px\s+(?:solid|dashed|dotted)(?:\s+(\S.*))?$/;
const parseCache = new Map<string, [string, unknown][]>();

function convertValue(key: string, value: unknown): [string, unknown][] {
  if (key === "border" && value === 0) return [["borderWidth", 0]];
  if (typeof value !== "string") return [[key, value]];
  const cacheKey = `${key}\u0000${value}`;
  const hit = parseCache.get(cacheKey);
  if (hit) return hit;

  let result: [string, unknown][];
  const px = PX.exec(value);
  const rem = REM.exec(value);
  const sideBorder = SIDE_BORDER.test(key)
    ? SIDE_BORDER_VALUE.exec(value)
    : null;
  if (sideBorder) {
    result = [[`${key}Width`, parseFloat(sideBorder[1])]];
    if (sideBorder[2]) result.push([`${key}Color`, sideBorder[2]]);
  } else if (key === "border" && value === "none")
    result = [[`borderWidth`, 0]];
  else if (px) result = [[key, parseFloat(px[1])]];
  else if (rem) result = [[key, parseFloat(rem[1]) * REM_PX]];
  else if (FLEX_ALIGN_KEYS.has(key) && LOGICAL.flex[value])
    result = [[key, LOGICAL.flex[value]]];
  else if (key === "textAlign" && LOGICAL.text[value])
    result = [[key, LOGICAL.text[value]]];
  else if (key === "cursor" && value === "unset") result = [[key, "default"]];
  else if (key === "resize") result = [];
  else if (SHORTHANDS.has(key) && /[\s]/.test(value)) {
    try {
      result = Object.entries(
        transform([[key, value]]) as Record<string, unknown>
      );
    } catch {
      result = [[key, value]];
    }
  } else if (key === "fontFamily") {
    const first = value
      .split(",")[0]
      ?.trim()
      .replace(/^["']|["']$/g, "");
    result = [[key, first || value]];
  } else if (key === "fontWeight") result = [[key, value]];
  else result = [[key, value]];

  parseCache.set(cacheKey, result);
  return result;
}

const OUTLINE = /^(\d+(?:\.\d+)?)px\s+(?:solid|dashed|dotted)\s+(\S.*)$/;
const CSS_VAR = /^var\(--([a-z0-9-]+)\)(?:\s*!important)?$/;

export function convertOutline(value: unknown): [string, unknown][] {
  if (typeof value !== "string") return [];
  const text = value.trim();
  if (text === "none" || /^\d+(?:\.\d+)?px\s+none\b/.test(text))
    return [["outlineWidth", 0]];
  // `1px solid`, with the colour in `outlineColor`.
  const colourless = /^(\d+(?:\.\d+)?)px\s+(?:solid|dashed|dotted)$/.exec(text);
  if (colourless)
    return [
      ["outlineWidth", parseFloat(colourless[1])],
      ["outlineOffset", 0]
    ];
  const match = OUTLINE.exec(text);
  if (!match) return [];
  const color = match[2].trim();
  const variable = CSS_VAR.exec(color);
  return [
    ["outlineWidth", parseFloat(match[1])],
    ["outlineColor", variable ? variable[1] : color],
    ["outlineOffset", 0]
  ];
}

const SIDES = ["Top", "Right", "Bottom", "Left"];

const FLEX_NUMBER = /^-?\d*\.?\d+$/;

function flexBasis(token: string): number | string | undefined {
  if (token === "auto" || token === "content") return "auto";
  const px = PX.exec(token);
  if (px) return parseFloat(px[1]);
  if (/^-?\d*\.?\d+%$/.test(token)) return token;
  if (token === "0") return 0;
  return undefined;
}

export function expandFlex(
  value: unknown
): Record<string, unknown> | undefined {
  if (typeof value === "number")
    return { flexGrow: value, flexShrink: 1, flexBasis: "0%" };
  if (typeof value !== "string") return undefined;
  const tokens = value.trim().split(/\s+/);
  if (tokens.length === 1) {
    const [token] = tokens;
    if (token === "none")
      return { flexGrow: 0, flexShrink: 0, flexBasis: "auto" };
    if (token === "auto")
      return { flexGrow: 1, flexShrink: 1, flexBasis: "auto" };
    if (token === "initial")
      return { flexGrow: 0, flexShrink: 1, flexBasis: "auto" };
    if (FLEX_NUMBER.test(token))
      return { flexGrow: parseFloat(token), flexShrink: 1, flexBasis: "0%" };
    const basis = flexBasis(token);
    if (basis === undefined) return undefined;
    return { flexGrow: 1, flexShrink: 1, flexBasis: basis };
  }
  if (tokens.length === 2) {
    if (!FLEX_NUMBER.test(tokens[0])) return undefined;
    const grow = parseFloat(tokens[0]);
    if (FLEX_NUMBER.test(tokens[1]))
      return {
        flexGrow: grow,
        flexShrink: parseFloat(tokens[1]),
        flexBasis: "0%"
      };
    const basis = flexBasis(tokens[1]);
    if (basis === undefined) return undefined;
    return { flexGrow: grow, flexShrink: 1, flexBasis: basis };
  }
  if (
    tokens.length === 3 &&
    FLEX_NUMBER.test(tokens[0]) &&
    FLEX_NUMBER.test(tokens[1])
  ) {
    const basis = flexBasis(tokens[2]);
    if (basis === undefined) return undefined;
    return {
      flexGrow: parseFloat(tokens[0]),
      flexShrink: parseFloat(tokens[1]),
      flexBasis: basis
    };
  }
  return undefined;
}

export function convertDeclarations(
  declarations: Declarations
): ConvertedStyle {
  const style: Record<string, unknown> = {};
  const converted: ConvertedStyle = { style };
  let isFlex = false;
  let nowrap = false;
  let ellipsis = false;
  const clipsToText =
    declarations.WebkitBackgroundClip === "text" ||
    declarations.backgroundClip === "text";

  for (const key in declarations) {
    let value = declarations[key];
    // `inherit` is what desktop text does already when nothing is set.
    if (value === undefined || value === null || value === "inherit") continue;
    // Desktop boxes already size to their content.
    if (value === "fit-content") continue;
    if (typeof value === "string") {
      // There is no cascade for `!important` to win.
      if (IMPORTANT.test(value)) value = value.replace(IMPORTANT, "");
      if (key !== "cursor" && UNDRAWABLE.test(value as string)) continue;
    }
    switch (key) {
      case "position":
        // No viewport-fixed or sticky boxes: the nearest drawable ones.
        if (value === "fixed") value = "absolute";
        else if (value === "sticky") value = "relative";
        else if (value === "static") continue;
        break;
      case "fontWeight":
        if (value === "bolder") value = 700;
        break;
      case "pointerEvents":
        if (value === "all") value = "auto";
        break;
      case "alignItems":
      case "alignSelf":
      case "alignContent":
      case "justifyContent":
        if (value === "start") value = "flex-start";
        else if (value === "end") value = "flex-end";
        break;
      case "display":
        if (value === "none") style.display = "none";
        else if (value === "flex" || value === "inline-flex") isFlex = true;
        continue;
      case "flex": {
        const expanded = expandFlex(value);
        if (expanded) Object.assign(style, expanded);
        else style.flex = value;
        continue;
      }
      case "textOverflow":
        ellipsis = value === "ellipsis";
        continue;
      case "whiteSpace":
        nowrap = value === "nowrap";
        continue;
      case "background":
      case "backgroundImage":
        // Gradients are drawn; images (`url()`) are not.
        if (typeof value !== "string" || value === "none") continue;
        // A background clipped to the text (a gradient as the text colour)
        // cannot be drawn: the text keeps its own colour and no box is filled.
        if (clipsToText) continue;
        if (GRADIENT.test(value)) style.experimental_backgroundImage = value;
        else if (key === "background" && !/url\(/.test(value))
          style.backgroundColor = value;
        continue;
      case "backgroundSize":
        if (value !== "auto") style.experimental_backgroundSize = value;
        continue;
      case "backgroundPosition":
        style.experimental_backgroundPosition = value;
        continue;
      case "userSelect":
        converted.selectable = value !== "none";
        continue;
      case "outline": {
        for (const [outlineKey, outlineValue] of convertOutline(value))
          style[outlineKey] = outlineValue;
        continue;
      }
      case "lineClamp":
      case "WebkitLineClamp":
        if (typeof value === "number" && value > 0)
          converted.numberOfLines = value;
        continue;
      case "objectFit":
        if (typeof value === "string") converted.objectFit = value;
        continue;
      case "colorScheme":
      case "wordBreak":
      case "overflowWrap":
      case "wordWrap":
      case "transition":
      case "animation":
        continue;
      case "overflow":
        if (value === "scroll") converted.scrolls ??= "y";
        break;
      case "overflowX":
      case "overflowY":
        if (value === "scroll")
          converted.scrolls =
            key === "overflowY" ? "y" : converted.scrolls ?? "x";
        style.overflow =
          value === "auto" ? "scroll" : value === "unset" ? "visible" : value;
        continue;
      case "transform":
        // CSS's one-argument skew() is a skew along x.
        if (typeof value === "string")
          value = value.replace(/\bskew\(([^,)]+)\)/g, "skewX($1)");
        break;
      case "inset":
        for (const side of ["top", "right", "bottom", "left"])
          for (const [, v] of convertValue(side, value)) style[side] = v;
        continue;
      case "size":
        for (const dimension of ["width", "height"])
          for (const [, v] of convertValue(dimension, value))
            style[dimension] = v;
        continue;
      case "textDecoration":
        if (typeof value === "string" && !/\s/.test(value)) {
          style.textDecorationLine = value;
          continue;
        }
        break;
      case "visibility":
        // `collapse` is `hidden` for everything but table rows.
        if (value === "hidden" || value === "collapse") {
          style.opacity = 0;
          style.pointerEvents = "none";
        }
        continue;
    }
    for (const [convertedKey, convertedValue] of convertValue(key, value)) {
      if (
        (convertedKey === "padding" || convertedKey === "margin") &&
        typeof convertedValue === "number"
      ) {
        for (const side of SIDES)
          style[`${convertedKey}${side}`] = convertedValue;
        delete style[convertedKey];
      } else style[convertedKey] = convertedValue;
    }
  }

  if (isFlex && style.flexDirection === undefined) style.flexDirection = "row";
  if (style.flexShrink === undefined && style.flex === undefined)
    style.flexShrink = 1;
  if (nowrap || (ellipsis && converted.numberOfLines === undefined))
    converted.numberOfLines = 1;
  const ratio = lineHeightRatio(style.lineHeight);
  if (ratio !== undefined)
    style.lineHeight =
      typeof style.fontSize === "number" ? ratio * style.fontSize : ratio;
  if (typeof style.fontWeight === "number")
    style.fontWeight = String(style.fontWeight);
  return converted;
}

export function convertStateDeclarations(declarations: Declarations) {
  const picked: Declarations = {};
  for (const key in declarations)
    if (STATE_PROPERTIES.has(key)) picked[key] = declarations[key];
  const { style } = convertDeclarations(picked);
  delete style.flexShrink;
  delete style.pointerEvents;
  // A state that shows a hidden element (`":hover .edit": { visibility:
  // "visible" }`) undoes the opacity that hides it.
  if (picked.visibility === "visible" && style.opacity === undefined)
    style.opacity = 1;
  return style;
}
