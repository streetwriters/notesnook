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

// Scrolls a group of scroll containers together, by the share of their
// scrollable height each one has scrolled. It only reads and writes the kit's
// UIElement scroll metrics (`scrollTop`, `scrollHeight`, `clientHeight`), so
// one implementation serves the web and desktop kits.

import { useCallback, useRef } from "react";
import type { UIElement } from "../contracts/elements";

type ScrollMetrics = Pick<
  UIElement,
  "scrollTop" | "scrollHeight" | "clientHeight"
>;

/** A scroll moved by less than this many pixels counts as the same position. */
const TOLERANCE = 1;

export class ScrollSyncGroup {
  private readonly panes = new Map<string, ScrollMetrics>();
  /** Positions this group set itself, whose scroll events must not echo back. */
  private readonly expected = new Map<string, number>();

  attach(key: string, element: ScrollMetrics | null) {
    if (element) this.panes.set(key, element);
    else this.panes.delete(key);
    this.expected.delete(key);
  }

  /** Call when the pane `key` scrolled; moves the other panes to match it. */
  scrolled(key: string) {
    const source = this.panes.get(key);
    if (!source) return;

    const expected = this.expected.get(key);
    this.expected.delete(key);
    if (
      expected !== undefined &&
      Math.abs(source.scrollTop - expected) <= TOLERANCE
    )
      return;

    const range = source.scrollHeight - source.clientHeight;
    const ratio = range > 0 ? source.scrollTop / range : 0;

    for (const [other, pane] of this.panes) {
      if (other === key) continue;
      const otherRange = pane.scrollHeight - pane.clientHeight;
      if (otherRange <= 0) continue;
      const top = Math.round(ratio * otherRange);
      if (Math.abs(pane.scrollTop - top) <= TOLERANCE) continue;
      this.expected.set(other, top);
      pane.scrollTop = top;
    }
  }
}

export interface ScrollSyncPaneProps {
  ref: (element: UIElement | null) => void;
  onScroll: () => void;
}

/**
 * Keeps scroll containers scrolled together. Spread `pane(key)` on each
 * `ScrollContainer` of the group: `<ScrollContainer {...pane("old")}>`.
 */
export function useScrollSync(): (key: string) => ScrollSyncPaneProps {
  const group = useRef<ScrollSyncGroup | null>(null);
  const panes = useRef(new Map<string, ScrollSyncPaneProps>());
  if (!group.current) group.current = new ScrollSyncGroup();

  return useCallback((key: string) => {
    let props = panes.current.get(key);
    if (!props) {
      const sync = group.current!;
      props = {
        ref: (element) => sync.attach(key, element),
        onScroll: () => sync.scrolled(key)
      };
      panes.current.set(key, props);
    }
    return props;
  }, []);
}
