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

import { environment } from "@platform";
import { Button, Flex } from "@notesnook/ui-kit";
import { useWindowControls } from "../../hooks/use-window-controls";
import { isMac } from "../../utils/platform";
import { IS_DESKTOP_APP } from "../../dialogs/desktop-bridge";
import { getWindowControls } from "../title-bar";
import { Separator } from "./action-bar";

/**
 * What desktop adds around the action bar: the traffic-light gap on macOS and
 * its own minimise, maximise and close buttons, because the window has no
 * native title bar to hold them.
 */
export function useActionBarChrome({
  isMobile,
  isTablet
}: {
  isMobile: boolean;
  isTablet: boolean;
}) {
  const { isMaximized, isFullscreen, hasNativeWindowControls } =
    useWindowControls();
  const windowControls = getWindowControls(
    hasNativeWindowControls,
    isFullscreen,
    isMaximized,
    isTablet,
    isMobile
  );
  const areWindowControlsVisible = windowControls.some(
    (control) => !control.hidden
  );

  return {
    leading:
      IS_DESKTOP_APP &&
      isMac() &&
      !isFullscreen &&
      !environment.hasNativeTitlebar ? (
        <Separator sx={{ alignSelf: "center", mx: "spacing4" }} />
      ) : null,
    trailing: areWindowControlsVisible ? (
      <>
        <Separator
          sx={{
            alignSelf: "center",
            mr: "spacing4"
          }}
        />
        <Flex
          sx={{
            alignItems: "center",
            justifyContent: "center",
            gap: "spacing3",
            flexShrink: 0,
            my: "spacing3"
          }}
        >
          {windowControls.map((tool, index) => (
            <Button
              data-test-id={tool.title}
              disabled={!tool.enabled}
              variant={tool.title === "Close" ? "error" : "secondary"}
              title={tool.title}
              key={tool.title}
              sx={{
                borderRadius: "radius1",
                width: "20px",
                height: "20px",
                justifyContent: "center",
                alignItems: "center",
                bg: "transparent",
                display: tool.hidden ? "none" : "Flex",
                flexShrink: 0,
                "&:hover svg path": {
                  fill:
                    tool.title === "Close"
                      ? "var(--accentForeground-error) !important"
                      : "var(--icon)"
                }
              }}
              onClick={tool.onClick}
            >
              <tool.icon size={15} />
            </Button>
          ))}
        </Flex>
      </>
    ) : null,
    endMargin:
      hasNativeWindowControls && !isMac() && !isMobile && !isTablet
        ? `calc(100vw - env(titlebar-area-width))`
        : 0
  };
}

/** The native tab strip scrolls itself. */
export function useTabStripDom(
  _currentTab: string | undefined,
  _activeSessionId: string | undefined
) {
  return {};
}
