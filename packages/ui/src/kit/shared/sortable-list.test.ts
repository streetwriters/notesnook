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

// @vitest-environment jsdom

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SortableItem } from "../contracts/lists";
import { createSortableList } from "./sortable-list";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

type Props = Record<string, unknown> & { children?: unknown };
type Handler = (event: object) => void;

// A stand-in for the target's Flex: a div that records its handlers, and
// reports a 100 x 40 size the way a real one does after layout.
const handlers = new Map<string, Props>();
let wrapper = 0;
const Flex = ((props: Props) => {
  // The list renders first, then its item wrappers in order.
  if (props.onPointerMove) {
    wrapper = 0;
    handlers.set("list", props);
  } else if (props.onPointerDown) handlers.set(`w${wrapper++}`, props);
  return createElement("div", null, props.children as never);
}) as unknown as Parameters<typeof createSortableList>[0];

const SortableList = createSortableList(Flex);

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  handlers.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(onMove: (move: object) => void, items: SortableItem[]) {
  const element: ReactElement = createElement(SortableList<SortableItem>, {
    items,
    direction: "horizontal",
    onMove,
    renderItem: (item) => createElement("span", null, item.id)
  });
  act(() => root.render(element));
  act(() => {
    for (const [, props] of handlers) {
      (props.onLayout as Handler | undefined)?.({
        nativeEvent: { layout: { width: 100, height: 40 } }
      });
    }
  });
}

function call(id: string, name: string, event: object) {
  act(() => (handlers.get(id)?.[name] as Handler)(event));
}

describe("SortableList", () => {
  it("does not start a drag until the pointer has moved 10px", () => {
    const onMove = vi.fn();
    render(onMove, [{ id: "a" }, { id: "b" }, { id: "c" }]);
    call("w0", "onPointerDown", { pageX: 0, pageY: 0 });
    call("list", "onPointerMove", { pageX: 5, pageY: 0, buttons: 1 });
    call("list", "onPointerUp", {});
    expect(onMove).not.toHaveBeenCalled();
  });

  it("moves the first item to the slot it is dropped over", () => {
    const onMove = vi.fn();
    render(onMove, [{ id: "a" }, { id: "b" }, { id: "c" }]);
    call("w0", "onPointerDown", { pageX: 0, pageY: 0 });
    call("list", "onPointerMove", { pageX: 220, pageY: 0, buttons: 1 });
    call("list", "onPointerUp", {});
    expect(onMove).toHaveBeenCalledWith({
      activeId: "a",
      overId: "c",
      index: 2,
      group: undefined
    });
  });

  it("refuses to drop on an item of another group", () => {
    const onMove = vi.fn();
    render(onMove, [
      { id: "a", group: "x" },
      { id: "b", group: "y" }
    ]);
    call("w0", "onPointerDown", { pageX: 0, pageY: 0 });
    call("list", "onPointerMove", { pageX: 120, pageY: 0, buttons: 1 });
    call("list", "onPointerUp", {});
    expect(onMove).not.toHaveBeenCalled();
  });

  it("drops nothing when the button is released away from the list", () => {
    const onMove = vi.fn();
    render(onMove, [{ id: "a" }, { id: "b" }]);
    call("w0", "onPointerDown", { pageX: 0, pageY: 0 });
    call("list", "onPointerMove", { pageX: 120, pageY: 0, buttons: 0 });
    call("list", "onPointerUp", {});
    expect(onMove).not.toHaveBeenCalled();
  });

  it("captures the pointer once the drag starts, and only then", () => {
    const capture = vi.fn();
    render(vi.fn(), [{ id: "a" }, { id: "b" }]);
    call("w0", "onPointerDown", { pageX: 0, pageY: 0 });
    call("list", "onPointerMove", { pageX: 4, pageY: 0, buttons: 1, capture });
    expect(capture).not.toHaveBeenCalled();
    call("list", "onPointerMove", { pageX: 40, pageY: 0, buttons: 1, capture });
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it("ignores Enter and Space from a control inside an item", () => {
    const onMove = vi.fn();
    render(onMove, [{ id: "a" }, { id: "b" }]);
    const item = {};
    const preventDefault = vi.fn();
    call("w0", "onKeyDown", {
      key: "Enter",
      target: {},
      currentTarget: item,
      preventDefault
    });
    expect(preventDefault).not.toHaveBeenCalled();
    call("w0", "onKeyDown", {
      key: "Enter",
      target: item,
      currentTarget: item,
      preventDefault
    });
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });
});
