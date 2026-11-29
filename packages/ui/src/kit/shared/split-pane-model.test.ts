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

import { describe, expect, it } from "vitest";
import {
  applySizes,
  collapsePane,
  createPanes,
  dragSash,
  expandPane,
  resetPane,
  type SplitStorage
} from "./split-pane-model";

function memory(initial: Record<string, unknown> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: SplitStorage = {
    get: <T>(key: string) => data.get(key) as T | undefined,
    set: (key, value) => void data.set(key, value),
    remove: (key) => void data.delete(key)
  };
  return { data, storage };
}

const configs = [
  { id: "nav", initialSize: 250, minSize: 50, snapSize: 150, maxSize: 400 },
  { id: "list", initialSize: 380, minSize: 200 },
  { id: "editor" }
];

describe("split pane model", () => {
  it("gives a pane without an initial size what the others leave", () => {
    const { storage } = memory();
    const panes = createPanes(configs, storage, "global");
    expect(applySizes(panes, 1400)).toEqual([250, 380, 770]);
  });

  it("saves sizes under the keys the web app always used", () => {
    const { storage, data } = memory();
    const panes = createPanes(configs, storage, "global");
    applySizes(panes, 1400);
    expect(data.get("csp:global-nav")).toBe(250);
    expect(data.get("csp:global-list")).toBe(380);
    expect(data.has("csp:global-editor")).toBe(true);
    collapsePane(panes, 0);
    expect(data.get("csp:global-nav:collapsed")).toBe(true);
    expect(data.get("csp:global-nav:expandedSize")).toBe(250);
    expandPane(panes, 0);
    expect(data.get("csp:global-nav:collapsed")).toBe(false);
    expect(data.has("csp:global-nav:expandedSize")).toBe(false);
  });

  it("reads saved sizes back", () => {
    const { storage } = memory({
      "csp:global-nav": 300,
      "csp:global-list": 500
    });
    const panes = createPanes(configs, storage, "global");
    expect(applySizes(panes, 1400)).toEqual([300, 500, 600]);
  });

  it("saves nothing without an id", () => {
    const { storage, data } = memory();
    applySizes(createPanes(configs, storage, undefined), 1400);
    expect(data.size).toBe(0);
  });

  it("moves a sash and takes the room from the next pane", () => {
    const panes = createPanes(configs, memory().storage, undefined);
    applySizes(panes, 1400);
    const axis = { last: 250 };
    expect(dragSash(panes, 0, 330, axis)).toBe(true);
    expect(applySizes(panes, 1400)).toEqual([330, 300, 770]);
  });

  it("snaps a pane to its minimum when dragged under half its snap size", () => {
    const panes = createPanes(configs, memory().storage, undefined);
    applySizes(panes, 1400);
    const axis = { last: 250 };
    for (let position = 210; position >= -150; position -= 40)
      dragSash(panes, 0, position, axis);
    expect(panes[0].size).toBe(50);
    expect(panes[1].size).toBe(580);
  });

  it("hands a drag to the pane before when a pane is at its limit", () => {
    const panes = createPanes(configs, memory().storage, undefined);
    applySizes(panes, 1400);
    // the list pane is at its minimum: the nav pane takes the drag
    panes[1].size = 200;
    panes[2].size = 950;
    const axis = { last: 630 };
    dragSash(panes, 1, 530, axis);
    expect(panes[0].size).toBe(150);
    expect(panes[1].size).toBe(300);
  });

  it("collapses, expands and resets", () => {
    const panes = createPanes(configs, memory().storage, undefined);
    applySizes(panes, 1400);
    panes[0].size = 320;
    expect(collapsePane(panes, 0)).toBe(true);
    expect(collapsePane(panes, 0)).toBe(false);
    expect(panes[0].expandedSize).toBe(320);
    expect(applySizes(panes, 1400)[0]).toBe(50);
    expandPane(panes, 0);
    expect(panes[0].size).toBe(320);
    resetPane(panes, 0);
    expect(panes[0].size).toBe(250);
    expect(panes[0].collapsed).toBe(false);
  });
});
