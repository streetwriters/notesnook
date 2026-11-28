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

import type { Notifications } from "../../../app/src/platform";

export const notifications: Notifications = {
  async isPermissionGranted() {
    return "Notification" in window && Notification.permission === "granted";
  },
  async requestPermission() {
    if (!("Notification" in window)) return false;
    return (await Notification.requestPermission()) === "granted";
  },
  /**
   * Resolves `true` when the user clicks the notification (the window is
   * focused first), `false` when it is closed or can't be shown.
   */
  show(options) {
    if (!("Notification" in window) || Notification.permission !== "granted")
      return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      const notification = new Notification(options.title, {
        body: options.body,
        silent: options.silent,
        tag: options.tag,
        requireInteraction: true
      });
      notification.onclick = () => {
        window.focus();
        resolve(true);
      };
      notification.onclose = () => resolve(false);
      notification.onerror = () => resolve(false);
    });
  }
};
