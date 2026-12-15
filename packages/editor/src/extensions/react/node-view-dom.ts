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

import { DOMOutputSpec } from "prosemirror-model";

type SpecAttrs = Record<string, unknown>;
type SpecElement = { tag: string; attrs: SpecAttrs; isContent: boolean };

export type RenderedDOMSpec = {
  dom: HTMLElement;
  contentDOM?: HTMLElement;
  elements: HTMLElement[];
  attrs: SpecAttrs[];
};

export function renderDOMSpec(spec: DOMOutputSpec): RenderedDOMSpec {
  const elements: HTMLElement[] = [];
  const attrs: SpecAttrs[] = [];
  let contentDOM: HTMLElement | undefined;

  walkDOMSpec(spec, (element, parent) => {
    const dom = document.createElement(element.tag);
    setAttrs(dom, {}, element.attrs);
    if (element.isContent) contentDOM = dom;
    if (parent !== undefined) elements[parent].append(dom);
    elements.push(dom);
    attrs.push(element.attrs);
  });

  return { dom: elements[0], contentDOM, elements, attrs };
}

export function patchDOMSpec(
  rendered: RenderedDOMSpec,
  spec: DOMOutputSpec
): boolean {
  const next: SpecElement[] = [];
  walkDOMSpec(spec, (element) => next.push(element));

  if (next.length !== rendered.elements.length) return false;
  for (let i = 0; i < next.length; ++i) {
    const dom = rendered.elements[i];
    if (dom.tagName.toLowerCase() !== next[i].tag.toLowerCase()) return false;
    if (next[i].isContent !== (dom === rendered.contentDOM)) return false;
  }

  for (let i = 0; i < next.length; ++i) {
    setAttrs(rendered.elements[i], rendered.attrs[i], next[i].attrs);
    rendered.attrs[i] = next[i].attrs;
  }
  return true;
}

function walkDOMSpec(
  spec: DOMOutputSpec,
  visit: (element: SpecElement, parent: number | undefined) => void
) {
  let index = 0;
  function walk(spec: DOMOutputSpec, parent: number | undefined) {
    if (!Array.isArray(spec) || typeof spec[0] !== "string")
      throw new Error("Node view DOM spec must be an array.");

    const [tag, maybeAttrs, ...rest] = spec;
    const hasAttrs = isAttrs(maybeAttrs);
    const children = hasAttrs ? rest : [maybeAttrs, ...rest];
    const isContent = children.includes(0);
    if (isContent && children.length > 1)
      throw new Error("The content hole must be the only child of its parent.");

    const current = index++;
    visit({ tag, attrs: hasAttrs ? maybeAttrs : {}, isContent }, parent);
    if (isContent) return;
    for (const child of children) {
      if (child === undefined) continue;
      walk(child, current);
    }
  }
  walk(spec, undefined);
}

function isAttrs(value: unknown): value is SpecAttrs {
  return (
    value != null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(value as Node).nodeType
  );
}

function setAttrs(dom: HTMLElement, prev: SpecAttrs, next: SpecAttrs) {
  for (const name of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    const prevValue = prev[name];
    const nextValue = next[name];
    if (prevValue === nextValue) continue;

    if (name === "class") {
      dom.classList.remove(...classNames(prevValue));
      dom.classList.add(...classNames(nextValue));
    } else if (nextValue == null || nextValue === false) {
      dom.removeAttribute(name);
    } else {
      dom.setAttribute(name, String(nextValue));
    }
  }
}

function classNames(value: unknown) {
  return typeof value === "string" ? value.split(/\s+/).filter(Boolean) : [];
}
