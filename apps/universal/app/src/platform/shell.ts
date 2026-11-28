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

export interface Shell {
  /**
   * Opens `url` in the browser. `_self` navigates this window instead; desktop
   * has no window to navigate and always opens the default browser.
   */
  openUrl(url: string, target?: "_self" | "_blank"): void;
  openPath(path: string): Promise<void>;
  showItemInFolder(path: string): Promise<void>;
  printHtml(title: string, html: string): Promise<boolean>;
}
