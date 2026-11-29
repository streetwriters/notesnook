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

// The sizing rules of the split pane, with no DOM and no React: the sizes and
// limits of each pane, what is saved between sessions, dragging a sash (with
// snapping, collapsing and handing the drag on to the pane before), and
// collapse, expand and reset. These are the rules apps/universal/web's split
// pane always had; `split-pane.tsx` draws them on both targets.

export interface PaneConfig {
  id: string;
  minSize?: number;
  maxSize?: number;
  snapSize?: number;
  initialSize?: number;
}

/** Where sizes are kept between sessions (the platform's config service). */
export interface SplitStorage {
  get<T>(key: string): T | undefined;
  set(key: string, value: unknown): void;
  remove(key: string): void;
}

/** One pane: its limits, and its size, collapsed state and size to expand to. */
export class PaneModel {
  readonly id: string;
  readonly min: number;
  readonly max: number;
  readonly snap: number;
  /** Infinity when the pane has none: it then takes its share of what is left. */
  readonly initialSize: number;
  nextSize?: number;
  private _size: number;
  private _collapsed: boolean;
  private _expandedSize: number | undefined;

  constructor(
    config: PaneConfig,
    private readonly storage: SplitStorage | undefined,
    private readonly key: string | undefined
  ) {
    this.id = config.id;
    this.min = config.minSize ?? 0;
    this.max = config.maxSize ?? Infinity;
    this.snap = config.snapSize ?? 0;
    this.initialSize = config.initialSize ?? Infinity;
    this._size = this.read<number>("") ?? config.initialSize ?? Infinity;
    this._collapsed = this.read<boolean>(":collapsed") ?? false;
    this._expandedSize = this.read<number>(":expandedSize");
  }

  private read<T>(suffix: string): T | undefined {
    return this.key ? this.storage?.get<T>(this.key + suffix) : undefined;
  }

  private write(suffix: string, value: unknown) {
    if (!this.key || !this.storage) return;
    if (value === null || value === undefined || value === Infinity)
      this.storage.remove(this.key + suffix);
    else this.storage.set(this.key + suffix, value);
  }

  get size() {
    return this._size;
  }
  set size(value: number) {
    this._size = value;
    this.write("", value);
  }

  get collapsed() {
    return this._collapsed;
  }
  set collapsed(value: boolean) {
    this._collapsed = value;
    this.write(":collapsed", value);
  }

  get expandedSize() {
    return this._expandedSize;
  }
  set expandedSize(value: number | undefined) {
    this._expandedSize = value;
    this.write(":expandedSize", value);
  }
}

export function createPanes(
  configs: PaneConfig[],
  storage: SplitStorage | undefined,
  autoSaveId: string | undefined
): PaneModel[] {
  const key = autoSaveId ? `csp:${autoSaveId}` : undefined;
  return configs.map(
    (config) =>
      new PaneModel(config, storage, key ? `${key}-${config.id}` : undefined)
  );
}

/**
 * The size of every pane in a window `wrapSize` wide: a pane without an
 * initial size takes an equal share of what the others leave.
 */
export function normalizeSizes(panes: PaneModel[], wrapSize: number) {
  let count = 0;
  let curSum = 0;
  const sizes = panes.map((pane) => {
    const size = pane.collapsed ? pane.min : pane.size;
    if (pane.initialSize === Infinity) count++;
    else curSum += size;
    return size;
  });
  if (count > 0 || curSum > wrapSize) {
    const average = (wrapSize - curSum) / count;
    return sizes.map((size, index) =>
      panes[index].initialSize === Infinity ? average : size
    );
  }
  return sizes;
}

/** Sets every pane to its normalized size and returns the sizes. */
export function applySizes(panes: PaneModel[], wrapSize: number) {
  const sizes = normalizeSizes(panes, wrapSize);
  panes.forEach((pane, index) => {
    pane.size = sizes[index];
  });
  return sizes;
}

/** Where the last drag step ended; the next step moves by the difference. */
export interface DragAxis {
  last: number;
}

/**
 * Moves the sash after pane `i` to `position`. Returns whether any pane
 * changed size. A pane at its limit hands the drag to the pane before it; a
 * pane with a snap size jumps to its minimum once dragged under half of it.
 */
export function dragSash(
  panes: PaneModel[],
  i: number,
  position: number,
  axis: DragAxis
): boolean {
  let distance = position - axis.last;
  axis.last = position;

  const current = panes[i];
  const next = panes[i + 1];
  if (!current || !next) return false;
  const rightBorder = panes
    .slice(0, i + 2)
    .reduce((sum, pane) => sum + pane.size, 0);

  if (current.collapsed) current.collapsed = false;

  if (current.size + distance >= rightBorder)
    distance = rightBorder - current.size;

  // The pane is at its limit: the pane before it takes the drag.
  if (
    current.size + distance >= current.max ||
    current.size + distance <= current.min
  ) {
    if (i > 0) {
      axis.last += -distance;
      return dragSash(panes, i - 1, position, axis);
    }
    return false;
  }

  current.nextSize = (current.nextSize || current.size) + distance;
  // The next pane stays within its own limits.
  next.nextSize = Math.min(
    next.max,
    Math.max(next.min, (next.nextSize || next.size) - distance)
  );

  if (current.snap > 0) {
    if (distance < 0 && current.nextSize <= current.snap / 2) {
      current.nextSize = current.min;
    } else if (current.nextSize < current.snap) {
      // Not yet past the snap size: the drag carries over to the next step.
      axis.last += -distance;
      return false;
    }
  }
  next.size = next.nextSize;
  current.size = current.nextSize;
  next.nextSize = undefined;
  current.nextSize = undefined;

  for (const pane of [current, next]) {
    if (pane.size === 0) pane.collapsed = true;
    if (pane.min === 0 && pane.size < pane.snap) {
      pane.collapsed = true;
      pane.size = 0;
    }
  }
  return true;
}

export function collapsePane(panes: PaneModel[], index: number) {
  const pane = panes[index];
  if (!pane || pane.collapsed) return false;
  pane.collapsed = true;
  pane.expandedSize = pane.size;
  return true;
}

export function expandPane(panes: PaneModel[], index: number) {
  const pane = panes[index];
  if (!pane || !pane.collapsed) return false;
  pane.collapsed = false;
  pane.size = pane.expandedSize ? pane.expandedSize : pane.initialSize;
  pane.expandedSize = undefined;
  return true;
}

export function resetPane(panes: PaneModel[], index: number) {
  const pane = panes[index];
  if (!pane) return false;
  pane.collapsed = false;
  pane.size = pane.initialSize;
  pane.expandedSize = undefined;
  return true;
}
