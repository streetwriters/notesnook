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

import { Children, isValidElement, ReactElement, ReactNode } from "react";
import { DOMOutputSpec } from "prosemirror-model";
import { ThemeUIStyleObject } from "@theme-ui/core";
import { sxToClassName } from "./node-view-styles.js";

export function NodeViewContent(): null {
  return null;
}

type NodeViewDOMElements = {
  [Tag in keyof JSX.IntrinsicElements]: (
    props: Omit<JSX.IntrinsicElements[Tag], "style"> & {
      sx?: ThemeUIStyleObject;
    }
  ) => null;
};

export const DOM = new Proxy(
  {},
  { get: (_, tag) => tag }
) as NodeViewDOMElements;

export function jsxToDOMSpec(element: ReactNode): DOMOutputSpec {
  const spec = toSpec(element);
  if (spec === 0)
    throw new Error("<NodeViewContent /> must be inside a DOM element.");
  return spec;
}

function toSpec(element: ReactNode): DOMOutputSpec | 0 {
  if (!isValidElement(element))
    throw new Error("A node view's dom must be a single DOM element.");
  if (element.type === NodeViewContent) return 0;
  if (typeof element.type !== "string")
    throw new Error(
      "A node view's dom can only contain DOM elements and <NodeViewContent />."
    );
  if ((element as { ref?: unknown }).ref)
    throw new Error("Refs are not supported in a node view's dom.");

  const { children, ...props } = (
    element as ReactElement<Record<string, unknown>>
  ).props;
  const attrs: Record<string, string | null> = {};
  const classNames: string[] = [];

  for (const [name, value] of Object.entries(props)) {
    if (name === "sx") {
      classNames.push(sxToClassName(value as ThemeUIStyleObject));
    } else if (name === "className") {
      if (value) classNames.push(String(value));
    } else if (name === "style") {
      throw new Error(
        `"style" is not supported in a node view's dom. Use "sx" instead.`
      );
    } else if (typeof value === "function") {
      throw new Error(
        `"${name}" is not supported in a node view's dom. Put event handlers in the component.`
      );
    } else {
      attrs[name === "htmlFor" ? "for" : name] =
        value == null ? null : String(value);
    }
  }
  if (classNames.length) attrs.class = classNames.join(" ");

  return [
    element.type,
    attrs,
    ...Children.toArray(children as ReactNode).map((child) => {
      if (!isValidElement(child))
        throw new Error("Text is not supported in a node view's dom.");
      return toSpec(child);
    })
  ];
}
