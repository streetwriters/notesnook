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
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type Ref
} from "react";
import type * as Contract from "../contracts/layout";
import type { UIElement } from "../contracts/elements";
import { config } from "@platform";
import { Global } from "@emotion/react";
import { Box as ThemeUIBox } from "@theme-ui/components";
import { MacScrollbar } from "mac-scrollbar";
import "mac-scrollbar/dist/mac-scrollbar.css";
import { KitBox as Box, KitFlex as Flex } from "./primitives";
import { LAYOUT_DEFAULTS_CSS } from "./kit-sx";
import { toThemeUISx } from "./sx";

export const TITLE_BAR_HEIGHT = 45;

export { Pane, SplitPane } from "./split-pane";

/**
 * The mac-scrollbar that both targets' app code scrolls in on the web
 * (`app/src/components/scroll-container`): it fills its parent's height and
 * takes its look from `sx`, which theme-ui handles.
 */
export const ScrollContainer = forwardRef(function ScrollContainer(
  props: Contract.ScrollContainerProps,
  ref: Ref<UIElement>
) {
  const { sx, children, ...rest } = props;
  return (
    <ThemeUIBox
      as={MacScrollbar as never}
      {...(rest as Record<string, unknown>)}
      ref={ref as never}
      {...{ minThumbSize: 40 }}
      sx={
        {
          position: "relative",
          height: "100%",
          ...toThemeUISx(sx)
        } as never
      }
    >
      {children}
    </ThemeUIBox>
  );
}) as typeof Contract.ScrollContainer;

export function TitleBar({
  height = TITLE_BAR_HEIGHT,
  sx,
  children
}: Contract.TitleBarProps) {
  return (
    <Flex
      data-test-id="title-bar"
      sx={{
        flexDirection: "row",
        alignItems: "center",
        height,
        flexShrink: 0,
        ...sx
      }}
    >
      {children}
    </Flex>
  );
}

// The page reset a standalone app needs (`apps/universal/web` has its own stylesheet),
// plus the layout defaults the kit draws on its boxes.
const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box}
*{outline:none;scrollbar-width:thin;scrollbar-color:var(--nn-scrollbar,rgba(128,128,128,.4)) transparent}
html,body,#root{height:100%;margin:0;padding:0}
body{overflow:hidden}
${LAYOUT_DEFAULTS_CSS}`;

export function LayoutRoot(props: Contract.LayoutRootProps) {
  return (
    <Flex
      sx={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        overflow: "hidden",
        bg: "background",
        color: "paragraph",
        fontFamily: "body",
        fontSize: "body"
      }}
    >
      <Global styles={BASE_CSS} />
      {props.children}
    </Flex>
  );
}
