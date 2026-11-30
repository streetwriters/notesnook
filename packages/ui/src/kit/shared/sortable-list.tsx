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

import { useRef, useState, type ReactNode } from "react";
import type * as Contract from "../contracts/lists";
import type { FlexProps } from "../contracts/primitives";
import {
  DRAG_DISTANCE,
  gapOf,
  shiftOf,
  slotForKey,
  targetIndex
} from "./sortable";

type Drag = {
  id: string;
  from: number;
  x: number;
  y: number;
  delta: number;
  active: boolean;
};

/**
 * The kit's sortable list, drawn with the target's `Flex`. It uses only
 * pointer events and each item's reported size, never the DOM: a press that
 * moves 10px starts a drag, the dragged item follows the pointer, and the
 * items between its slot and the one it is over move aside. Space or Enter
 * picks an item up, the arrow keys move it and Space or Enter drops it, and
 * Escape cancels.
 */
type FlexComponent = (
  props: Partial<
    Pick<
      FlexProps,
      | "sx"
      | "tabIndex"
      | "onLayout"
      | "onPointerDown"
      | "onPointerMove"
      | "onPointerUp"
      | "onKeyDown"
      | "data-test-id"
    >
  > & { children?: ReactNode }
) => ReactNode;

export function createSortableList(Flex: FlexComponent) {
  return function SortableList<T extends Contract.SortableItem>(
    props: Contract.SortableListProps<T>
  ) {
    const { items, renderItem, onMove, direction = "vertical" } = props;
    const vertical = direction === "vertical";
    const [sizes, setSizes] = useState<Record<string, number>>({});
    const [total, setTotal] = useState<number>();
    const [drag, setDrag] = useState<Drag>();
    const [picked, setPicked] = useState<{ id: string; to: number }>();
    const dragRef = useRef<Drag>();
    dragRef.current = drag;

    const measured = items.map((item) => sizes[item.id] ?? 0);
    const gap = gapOf(measured, total);
    const from = drag
      ? items.findIndex((item) => item.id === drag.id)
      : picked
      ? items.findIndex((item) => item.id === picked.id)
      : -1;
    const to =
      drag && drag.active && from >= 0
        ? targetIndex(measured, gap, from, drag.delta)
        : picked
        ? picked.to
        : from;
    const moving = from >= 0 && (drag?.active || !!picked);

    function drop(target: number) {
      if (from < 0 || target === from) return;
      const active = items[from];
      const over = items[target];
      if (active.group !== over.group) return;
      onMove({
        activeId: active.id,
        overId: over.id,
        index: target,
        group: over.group
      });
    }

    function finish() {
      if (drag?.active) drop(to);
      setDrag(undefined);
    }

    return (
      <Flex
        data-test-id={props["data-test-id"]}
        sx={{
          flexDirection: vertical ? "column" : "row",
          ...props.sx
        }}
        onLayout={(event) =>
          setTotal(
            vertical
              ? event.nativeEvent.layout.height
              : event.nativeEvent.layout.width
          )
        }
        onPointerMove={(event) => {
          const current = dragRef.current;
          if (!current) return;
          if (event.buttons === 0) return setDrag(undefined);
          const delta = vertical
            ? event.pageY - current.y
            : event.pageX - current.x;
          const dx = event.pageX - current.x;
          const dy = event.pageY - current.y;
          const active =
            current.active || Math.hypot(dx, dy) >= DRAG_DISTANCE;
          // keep hearing the pointer when it leaves the list during a drag
          if (active && !current.active) event.capture?.();
          setDrag({ ...current, delta, active });
        }}
        onPointerUp={finish}
      >
        {items.map((item, index) => {
          const isDragging = moving && index === from;
          const shift = moving
            ? isDragging
              ? drag?.active
                ? drag.delta
                : 0
              : shiftOf(index, from, to, measured, gap)
            : 0;
          const picking = picked?.id === item.id;
          return (
            <Flex
              key={item.id}
              tabIndex={0}
              sx={{
                flexDirection: vertical ? "column" : "row",
                zIndex: isDragging ? 1 : 0,
                transform: `translate${vertical ? "Y" : "X"}(${shift}px)`
              }}
              onLayout={(event) => {
                const { width, height } = event.nativeEvent.layout;
                const size = vertical ? height : width;
                setSizes((current) =>
                  current[item.id] === size
                    ? current
                    : { ...current, [item.id]: size }
                );
              }}
              onPointerDown={(event) =>
                setDrag({
                  id: item.id,
                  from: index,
                  x: event.pageX,
                  y: event.pageY,
                  delta: 0,
                  active: false
                })
              }
              onKeyDown={(event) => {
                // keys from controls inside the item (a close button) are theirs
                if (event.target !== event.currentTarget) return;
                if (event.key === "Escape") return setPicked(undefined);
                if (event.key === " " || event.key === "Enter") {
                  if (!picking) {
                    setPicked({ id: item.id, to: index });
                  } else {
                    drop(picked.to);
                    setPicked(undefined);
                  }
                  return event.preventDefault();
                }
                if (!picking) return;
                const slot = slotForKey(
                  event.key,
                  picked.to,
                  items.length,
                  vertical
                );
                if (slot === undefined) return;
                event.preventDefault();
                setPicked({ id: item.id, to: slot });
              }}
            >
              {renderItem(item, {
                isDragging: !!isDragging,
                isOver: !!moving && index === to && index !== from
              })}
            </Flex>
          );
        })}
      </Flex>
    );
  };
}
