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

import { useEffect, type ReactNode } from "react";

/** The web page sits under the browser's own chrome, so nothing is added. */
export function useActionBarChrome(_: {
  isMobile: boolean;
  isTablet: boolean;
}): {
  leading: ReactNode;
  trailing: ReactNode;
  endMargin: number;
} {
  return { leading: null, trailing: null, endMargin: 0 };
}

/** DOM behaviour of the tab strip: keep the active tab in view, and turn the
 * wheel into horizontal scrolling. */
export function useTabStripDom(
  currentTab: string | undefined,
  activeSessionId: string | undefined
) {
  useEffect(() => {
    if (!currentTab) return;

    document.getElementById(`tab-${currentTab}`)?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "nearest"
    });
  }, [activeSessionId, currentTab]);

  return {
    onWheel: (e: { deltaX: number; deltaY: number }) => {
      const scrollcontainer = document.querySelector(".tabsScroll");
      if (!scrollcontainer) return;
      if (e.deltaX !== 0) return;
      scrollcontainer.scrollLeft += e.deltaY;
    }
  };
}
