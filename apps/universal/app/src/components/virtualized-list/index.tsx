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
  forwardRef,
  useCallback,
  useMemo,
  useRef,
  type ReactNode
} from "react";
import {
  Box,
  Flex,
  Virtuoso,
  useScrollParent,
  type SxProp,
  type VirtuosoHandle
} from "@notesnook/ui-kit";

type Root = NonNullable<Parameters<typeof useScrollParent>[0]["current"]>;

export type VirtualizedListProps<T, C> = {
  items: T[];
  estimatedSize: number;
  getItemKey: (index: number, items: T[]) => string;
  context?: C;
  renderItem: (props: { item: T; index: number; context: C }) => ReactNode;
  itemGap?: number;
  overscan?: number;
  header?: ReactNode;
  /** Accepted for callers that name how their rows are measured; rows are always measured. */
  mode?: "fixed" | "dynamic";
  /**
   * apps/universal/web's list is as tall as its rows, inside whatever scrolls. Virtuoso
   * needs a height: with this the list is `items.length` estimated rows tall
   * instead of filling its parent. For short, fixed-row lists in a scroller.
   * A list inside a scroll container (web) is always like this: its rows are
   * drawn in that container, which scrolls them.
   */
  autoHeight?: boolean;
  "data-test-id"?: string;
  sx?: SxProp;
};

/** Draws `context.header` above the rows, as the list container does. */
export function ListHeader(props: { context?: { header?: ReactNode } }) {
  return <>{props.context?.header}</>;
}

const WITH_HEADER = { Header: ListHeader };
const NO_COMPONENTS = {};

function VirtualizedListInner<T, C>(
  props: VirtualizedListProps<T, C>,
  ref: React.ForwardedRef<VirtuosoHandle>
) {
  const {
    items,
    getItemKey,
    renderItem: Item,
    estimatedSize,
    context,
    itemGap = 0,
    overscan = 400,
    header,
    autoHeight,
    sx
  } = props;

  // The gap is `style`, not `sx`: a number in `sx` picks from the web theme's
  // spacing scale.
  const itemContent = useCallback(
    (index: number) => (
      <Box style={{ paddingBottom: itemGap }}>
        <Item
          item={items[index]}
          index={index}
          context={context || ({} as C)}
        />
      </Box>
    ),
    [items, context, itemGap]
  );
  const computeItemKey = useCallback(
    (index: number) => getItemKey(index, items),
    [getItemKey, items]
  );
  const listContext = useMemo(() => ({ header }), [header]);
  const root = useRef<Root>(null);
  const scrollParent = useScrollParent(root);

  return (
    <Flex
      ref={root as never}
      data-test-id={props["data-test-id"] || "virtualized-list"}
      sx={
        {
          flex: autoHeight || scrollParent ? undefined : 1,
          flexDirection: "column",
          overflow: scrollParent ? undefined : "hidden",
          ...sx
        } as never
      }
    >
      <Virtuoso
        ref={ref}
        customScrollParent={scrollParent as never}
        style={
          scrollParent
            ? undefined
            : autoHeight
            ? { height: items.length * (estimatedSize + itemGap) }
            : { flex: 1 }
        }
        totalCount={items.length}
        computeItemKey={computeItemKey}
        itemContent={itemContent}
        context={listContext}
        components={header ? WITH_HEADER : NO_COMPONENTS}
        defaultItemHeight={estimatedSize + itemGap}
        increaseViewportBy={overscan}
      />
    </Flex>
  );
}

export const VirtualizedList = forwardRef(VirtualizedListInner) as <T, C>(
  props: VirtualizedListProps<T, C> & {
    ref?: React.Ref<VirtuosoHandle>;
  }
) => JSX.Element;
