/*
This file is part of Appojournal, a fork of the Notesnook project
(https://notesnook.com/).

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

/**
 * Tells the server that the app was just unlocked, so it can e-mail the
 * owner an alert (who, from which IP, when). The server reads the IP and the
 * time itself; nothing about the journal is sent. If the server has no
 * alerts set up, or there is no server (e.g. a local build), this does
 * nothing and never blocks the unlock.
 */
export function notifyUnlock() {
  if (typeof fetch !== "function" || !navigator.onLine) return;
  fetch("/api/alerts/unlock", {
    method: "POST",
    credentials: "omit",
    keepalive: true
  }).catch(() => {});
}
