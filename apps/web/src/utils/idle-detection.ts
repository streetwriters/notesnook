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

const ACTIVITY_EVENTS = [
  "mousemove",
  "mousedown",
  "wheel",
  "keydown",
  "scroll",
  "touchstart",
  "touchmove",
  "pointerdown"
] as const;

/**
 * Calls `onTrigger` once there has been no user activity for `ms`.
 *
 * The clock starts right away (not on the first event), and idle time is
 * measured with timestamps instead of one long timer, because browsers
 * throttle timers in background tabs. Time spent in a hidden tab counts as
 * idle, and is checked as soon as the tab is shown again.
 */
export function startIdleDetection(ms: number, onTrigger: () => void) {
  let lastActivity = Date.now();
  let triggered = false;

  function onActivity() {
    lastActivity = Date.now();
  }
  function check() {
    if (triggered || Date.now() - lastActivity < ms) return;
    triggered = true;
    onTrigger();
  }

  for (const event of ACTIVITY_EVENTS)
    window.addEventListener(event, onActivity, { passive: true });
  document.addEventListener("visibilitychange", check);
  const interval = setInterval(check, Math.min(15_000, ms));

  return () => {
    clearInterval(interval);
    for (const event of ACTIVITY_EVENTS)
      window.removeEventListener(event, onActivity);
    document.removeEventListener("visibilitychange", check);
  };
}
