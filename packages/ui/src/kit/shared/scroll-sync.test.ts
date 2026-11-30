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
import { ScrollSyncGroup } from "./scroll-sync";

function pane(scrollHeight: number, clientHeight = 100) {
  return { scrollTop: 0, scrollHeight, clientHeight };
}

describe("ScrollSyncGroup", () => {
  it("scrolls the other panes by the same share of their range", () => {
    const group = new ScrollSyncGroup();
    const a = pane(300); // range 200
    const b = pane(500); // range 400
    group.attach("a", a);
    group.attach("b", b);

    a.scrollTop = 50;
    group.scrolled("a");
    expect(b.scrollTop).toBe(100);

    a.scrollTop = 200;
    group.scrolled("a");
    expect(b.scrollTop).toBe(400);
  });

  it("ignores the scroll event of a position it set itself", () => {
    const group = new ScrollSyncGroup();
    const a = pane(300);
    const b = pane(500);
    group.attach("a", a);
    group.attach("b", b);

    a.scrollTop = 100;
    group.scrolled("a");
    expect(b.scrollTop).toBe(200);

    // b's echo arrives; a must not move
    a.scrollTop = 99;
    group.scrolled("b");
    expect(a.scrollTop).toBe(99);

    // a real scroll of b afterwards does move a
    b.scrollTop = 0;
    group.scrolled("b");
    expect(a.scrollTop).toBe(0);
  });

  it("leaves a pane that cannot scroll alone and stops syncing a detached one", () => {
    const group = new ScrollSyncGroup();
    const a = pane(300);
    const short = pane(80);
    const c = pane(300);
    group.attach("a", a);
    group.attach("short", short);
    group.attach("c", c);
    group.attach("c", null);

    a.scrollTop = 200;
    group.scrolled("a");
    expect(short.scrollTop).toBe(0);
    expect(c.scrollTop).toBe(0);
  });
});
