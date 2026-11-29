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

import { Link, type LinkProps, type UIMouseEvent } from "@notesnook/ui-kit";
import { clipboard, environment, shell } from "@platform";
import { strings } from "@notesnook/intl";
import { Menu } from "../../hooks/use-menu";

/**
 * A link that opens in the browser. On web it is a plain anchor, so the
 * browser gives it middle-click, its context menu and "open in new tab". The
 * native app has no anchors: it opens the URL on click (the kit's Link does)
 * and here also on middle-click, and a right-click offers to open or copy it.
 */
export function ExternalLink(props: LinkProps & { href: string }) {
  const { href } = props;
  if (environment.platform === "web")
    return <Link target="_blank" rel="noreferrer" {...props} />;

  return (
    <Link
      {...props}
      onAuxClick={(e: UIMouseEvent) => {
        if (e.button === 1) shell.openUrl(href);
      }}
      onContextMenu={(e: UIMouseEvent) => {
        e.preventDefault();
        Menu.openMenu([
          {
            type: "button",
            key: "open-link",
            title: strings.openLink(),
            onClick: () => shell.openUrl(href)
          },
          {
            type: "button",
            key: "copy-link",
            title: strings.copyLink(),
            onClick: () => clipboard.write({ "text/plain": href })
          }
        ]);
      }}
    />
  );
}
