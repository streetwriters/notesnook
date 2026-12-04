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

import { test, expect } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { VirtualizedList } from "../src/components/virtualized-list";
import { VirtualizedGrid } from "../src/components/virtualized-grid";

function createScrollElement() {
  const element = document.createElement("div");
  Object.defineProperty(element, "offsetHeight", { value: 500 });
  Object.defineProperty(element, "offsetWidth", { value: 300 });
  document.body.appendChild(element);
  return element;
}

async function render(children: (scrollElement: Element) => JSX.Element) {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const scrollElement = createScrollElement();
  const container = document.createElement("div");
  scrollElement.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(children(scrollElement)));
  const rows = container.querySelectorAll("[data-index]").length;
  root.unmount();
  scrollElement.remove();
  return rows;
}

const items = Array.from({ length: 3000 }, (_, i) => i);

test("dynamic list should not render every item when items are empty", async () => {
  const rows = await render((scrollElement) => (
    <VirtualizedList
      mode="dynamic"
      estimatedSize={25}
      items={items}
      getItemKey={(index) => `${index}`}
      scrollElement={scrollElement}
      renderItem={() => null}
    />
  ));
  expect(rows).toBeLessThan(50);
});

test("dynamic grid should not render every item when items are empty", async () => {
  const rows = await render((scrollElement) => (
    <VirtualizedGrid
      mode="dynamic"
      columns={2}
      estimatedSize={25}
      items={items}
      getItemKey={(index) => `${index}`}
      scrollElement={scrollElement}
      renderItem={() => null}
    />
  ));
  expect(rows).toBeLessThan(100);
});
