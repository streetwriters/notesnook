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

import React, { PropsWithChildren } from "react";
import {
  ScrollContainer as MacScrollbar,
  type ScrollContainerProps as MacScrollbarProps
} from "@notesnook/ui-kit";

// The kit's props with its `data-*` index signature left out: react-virtuoso's
// Scroller slot can't take that signature. data-test-id stays, the one the app uses.
type ScrollProps = Omit<MacScrollbarProps, `data-${string}`> & {
  "data-test-id"?: string;
};

export type ScrollContainerProps = {
  style?: React.CSSProperties;
  forwardedRef?: (ref: HTMLDivElement | null) => void;
} & ScrollProps;

const ScrollContainer = ({
  children,
  forwardedRef,
  style,
  ...props
}: PropsWithChildren<ScrollContainerProps>) => {
  return (
    <MacScrollbar
      suppressScrollX
      minThumbSize={40}
      {...props}
      ref={(div) => {
        forwardedRef && forwardedRef(div as HTMLDivElement);
      }}
      style={{
        position: "relative",
        height: "100%",
        ...style
      }}
    >
      {children}
    </MacScrollbar>
  );
};
export default ScrollContainer;

type FlexScrollContainerProps = {
  id?: string;
  className?: string;
  style?: React.CSSProperties;
  scrollRef?: React.Ref<HTMLElement>;
} & ScrollProps;

export function FlexScrollContainer({
  id,
  children,
  style,
  className,
  scrollRef,
  ...restProps
}: PropsWithChildren<FlexScrollContainerProps>) {
  return (
    <MacScrollbar
      {...restProps}
      ref={scrollRef}
      id={id}
      className={className}
      style={style}
      minThumbSize={40}
    >
      {children}
    </MacScrollbar>
  );
}
