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

import type { Lifecycle } from "../../../app/src/platform";

// Set while something the app opened itself (a file picker, a print
// dialog) takes the focus away, so that change isn't treated as the user
// leaving the page.
let ignoreNext = false;

function isEventIgnored() {
  if (ignoreNext) {
    ignoreNext = false;
    return true;
  }
  return false;
}

const IDLE_EVENTS = [
  "mousemove",
  "wheel",
  "keydown",
  "scroll",
  "touchmove",
  "touchstart",
  "click",
  "focus",
  "blur"
] as const;

export const lifecycle: Lifecycle = {
  onVisibilityChanged(handler) {
    const onVisibilityChanged = () => {
      if (isEventIgnored()) return;
      handler("visibilitychange", document.hidden);
    };
    const onFocus = () => {
      if (isEventIgnored()) return;
      if (!window.document.hasFocus()) return;
      handler("focus", false);
    };
    const onBlur = () => {
      if (isEventIgnored()) return;
      if (window.document.hasFocus()) return;
      handler("blur", true);
    };

    document.addEventListener("visibilitychange", onVisibilityChanged);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pageshow", onFocus);
    window.addEventListener("pagehide", onBlur);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChanged);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pageshow", onFocus);
      window.removeEventListener("pagehide", onBlur);
    };
  },
  ignoreNextVisibilityChange() {
    ignoreNext = true;
  },
  onNetworkStatusChanged(handler) {
    const online = () => handler("online");
    const offline = () => handler("offline");
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  },
  isOnline: () => navigator.onLine,
  async waitForInternet() {
    if (navigator.onLine) return true;
    return new Promise<boolean>((resolve) =>
      window.addEventListener("online", () => resolve(true), { once: true })
    );
  },
  startIdleDetection(ms, onTrigger) {
    let timeout = 0;
    function onEvent() {
      clearTimeout(timeout);
      timeout = setTimeout(onTrigger, ms) as unknown as number;
    }
    for (const event of IDLE_EVENTS) window.addEventListener(event, onEvent);
    return () => {
      clearTimeout(timeout);
      for (const event of IDLE_EVENTS)
        window.removeEventListener(event, onEvent);
    };
  },
  async restart() {
    window.location.reload();
  },
  reload() {
    window.location.reload();
  }
};
