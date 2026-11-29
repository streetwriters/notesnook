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

import {
  Children,
  forwardRef,
  isValidElement,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactElement
} from "react";
import type { PointerMoveEvent } from "../../contracts/primitives";
import type {
  PaneProps,
  SplitPaneHandle,
  SplitPaneProps
} from "../../contracts/layout";
import { config } from "@platform";
import {
  applySizes,
  collapsePane,
  createPanes,
  dragSash,
  expandPane,
  resetPane,
  type DragAxis,
  type PaneConfig,
  type PaneModel
} from "./model";

// One split pane for both targets, written with the kit's `Box` and `sx`
// only: the web and native kits draw the same tree. The sizing rules are in
// `split-pane-model.ts`.

/** A pane's place in a split pane; `SplitPane` draws it. */
export function Pane(_props: PaneProps): JSX.Element | null {
  return null;
}

type LayoutEvent = {
  nativeEvent: { layout: { width: number; height: number } };
};

const DEFAULT_SASH_SIZE = 4;

function paneElements(children: SplitPaneProps["children"]) {
  return Children.toArray(children).filter(
    (child): child is ReactElement<PaneProps> =>
      isValidElement(child) && typeof (child.props as PaneProps).id === "string"
  );
}

function toConfig(props: PaneProps): PaneConfig {
  return {
    id: props.id,
    minSize: props.minSize,
    maxSize: props.maxSize,
    snapSize: props.snapSize,
    initialSize: props.initialSize
  };
}

/**
 * The split pane drawn with a target's `Box` (each kit passes its own: this
 * file can't import the kit it is a part of).
 */
export function createSplitPane(Box: ComponentType<any>) {
  const SplitPane = forwardRef<SplitPaneHandle, SplitPaneProps>(
    function SplitPane(props, ref) {
      const {
        direction,
        autoSaveId,
        allowResize = true,
        sashSize = DEFAULT_SASH_SIZE,
        onChange,
        sx,
        children
      } = props;
      const testId = props["data-test-id"];
      // "vertical" panes sit side by side, "horizontal" ones are stacked.
      const sideBySide = direction === "vertical";

      const elements = paneElements(children);
      const configs = elements.map((element) => toConfig(element.props));
      const configKey = JSON.stringify([autoSaveId, configs]);

      const panes = useRef<PaneModel[]>([]);
      const built = useRef<string | undefined>(undefined);
      if (built.current !== configKey) {
        // The panes changed: keep what each pane that is still there had.
        const previous = panes.current;
        const next = createPanes(configs, config, autoSaveId);
        for (const pane of next) {
          const old = previous.find((p) => p.id === pane.id);
          if (!old) continue;
          pane.size = old.size;
          pane.collapsed = old.collapsed;
          pane.expandedSize = old.expandedSize;
        }
        panes.current = next;
        built.current = configKey;
      }

      const [wrapSize, setWrapSize] = useState<number>();
      const [sizes, setSizes] = useState<number[]>();
      const [dragging, setDragging] = useState<number>();
      const axis = useRef<DragAxis>({ last: 0 });
      const lastPress = useRef<{ index: number; time: number } | undefined>(
        undefined
      );
      const onChangeRef = useRef(onChange);
      onChangeRef.current = onChange;
      const wrapRef = useRef<number | undefined>(undefined);
      wrapRef.current = wrapSize;

      // Until the pane has a size, nothing is laid out and there is nothing to
      // collapse, expand or reset: the app asks for those once on mount.
      const measured = useCallback(() => wrapRef.current !== undefined, []);

      const refresh = useCallback(() => {
        const size = wrapRef.current;
        if (size === undefined) return;
        const next = applySizes(panes.current, size);
        setSizes(next);
        onChangeRef.current?.(next);
      }, []);

      // Sizes are worked out again when the window or the panes change.
      useLayoutEffect(() => {
        refresh();
      }, [wrapSize, configKey, refresh]);

      useImperativeHandle(
        ref,
        () => ({
          collapse(index) {
            if (measured() && collapsePane(panes.current, index)) refresh();
          },
          expand(index) {
            if (measured() && expandPane(panes.current, index)) refresh();
          },
          reset(index) {
            if (measured() && resetPane(panes.current, index)) refresh();
          },
          isCollapsed: (index) => !!panes.current[index]?.collapsed,
          hasExpandedSize: (index) => !!panes.current[index]?.expandedSize
        }),
        [refresh]
      );

      const pointer = (event: { pageX: number; pageY: number }) =>
        sideBySide ? event.pageX : event.pageY;

      // The sash that is held, kept in a ref too: a move that comes before the
      // drag area has been drawn reaches the sash and must still count.
      const held = useRef<number | undefined>(undefined);
      const endDrag = () => {
        held.current = undefined;
        setDragging(undefined);
      };
      const moveSash = (event: PointerMoveEvent) => {
        const index = held.current;
        if (index === undefined) return;
        if (event.buttons === 0) return endDrag();
        if (dragSash(panes.current, index, pointer(event), axis.current))
          refresh();
      };
      const cursor = sideBySide ? "col-resize" : "row-resize";

      const items: JSX.Element[] = [];
      elements.forEach((element, index) => {
        const pane = element.props;
        const model = panes.current[index];
        // A pane without an initial size takes what the others leave.
        const flexible = model.initialSize === Infinity && !model.collapsed;
        const size = sizes?.[index] ?? model.size;
        const sized = !flexible && Number.isFinite(size);
        items.push(
          <Box
            key={pane.id}
            id={pane.id}
            className={`pane-${pane.id}`}
            data-test-id={pane["data-test-id"] ?? `pane-${pane.id}`}
            sx={
              {
                display: "flex",
                flexDirection: "column",
                minWidth: 0,
                minHeight: 0,
                overflow: "hidden",
                ...pane.sx,
                ...(sized
                  ? {
                      [sideBySide ? "width" : "height"]: size,
                      flexBasis: "auto",
                      flexGrow: 0,
                      flexShrink: 0
                    }
                  : { flex: 1 })
              } as never
            }
          >
            {pane.children}
          </Box>
        );
        if (index === elements.length - 1) return;
        items.push(
          <Box
            key={`${pane.id}-sash`}
            sx={
              {
                position: "relative",
                zIndex: 5,
                flexShrink: 0,
                [sideBySide ? "width" : "height"]: 0
              } as never
            }
          >
            <Box
              role="Resizer"
              data-test-id={`${testId ?? "split-pane"}-sash-${index}`}
              sx={
                {
                  position: "absolute",
                  cursor: allowResize ? cursor : "default",
                  ...(sideBySide
                    ? {
                        top: 0,
                        bottom: 0,
                        left: -sashSize / 2,
                        width: sashSize
                      }
                    : {
                        left: 0,
                        right: 0,
                        top: -sashSize / 2,
                        height: sashSize
                      })
                } as never
              }
              onPointerDown={
                allowResize
                  ? (event: PointerMoveEvent) => {
                      // The held sash is covered by the drag area, which takes
                      // the clicks: a second press in quick succession is the
                      // double click.
                      const now = Date.now();
                      const last = lastPress.current;
                      lastPress.current = { index, time: now };
                      if (
                        last &&
                        last.index === index &&
                        now - last.time < 400
                      ) {
                        lastPress.current = undefined;
                        if (resetPane(panes.current, index)) refresh();
                        return;
                      }
                      axis.current.last = pointer(event);
                      held.current = index;
                      setDragging(index);
                    }
                  : undefined
              }
              onPointerMove={allowResize ? moveSash : undefined}
              onPointerUp={endDrag}
            />
          </Box>
        );
      });

      return (
        <Box
          data-test-id={testId}
          sx={
            {
              display: "flex",
              flex: 1,
              width: "100%",
              height: "100%",
              position: "relative",
              flexDirection: sideBySide ? "row" : "column",
              ...sx
            } as never
          }
          onLayout={(event: LayoutEvent) => {
            const layout = event.nativeEvent.layout;
            const size = sideBySide ? layout.width : layout.height;
            setWrapSize((previous) => (previous === size ? previous : size));
          }}
        >
          {items}
          {dragging !== undefined ? (
            // While a sash is held the pointer is followed over the whole pane,
            // so a drag that leaves the sash (or a child that takes the pointer)
            // keeps going.
            <Box
              sx={
                {
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  zIndex: 10,
                  cursor
                } as never
              }
              onPointerMove={moveSash}
              onPointerUp={endDrag}
            />
          ) : null}
        </Box>
      );
    }
  );
  return { SplitPane, Pane };
}
