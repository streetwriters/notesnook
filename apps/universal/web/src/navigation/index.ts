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

import { useEffect, useState } from "react";
import { EventManager } from "@notesnook/core";
import { history, type HistoryLocation } from "@platform";
import Config from "../utils/config";
import type { HashRoute } from "./hash-routes";
import type { ReplaceParametersInPath } from "./types";
import { HomePage } from "../stores/setting-store";

export const NavigationEvents = new EventManager();

export const navigationHistory = {
  get state() {
    return history.state;
  },
  back() {
    history.back();
  }
};

// The browser's own back/forward navigation.
history.subscribe((change) => {
  NavigationEvents.publish(change.type, { notify: true });
});

export function navigate(
  url: string,
  options: {
    notify?: boolean;
    replace?: boolean;
    query?: URLSearchParams;
  } = {}
) {
  const { query, replace } = options;
  if (query !== null && typeof query === "object")
    url += "?" + query.toString();
  const location = makeURL(url, getCurrentHash());
  if (replace) history.replace(location);
  else history.push(location);

  NavigationEvents.publish("popstate");
}

type HashNavigateOptions = {
  replace?: boolean;
  notify?: boolean;
  addNonce?: boolean;
};

let lastNonce = 0;
export function hashNavigate<TPath extends HashRoute>(
  path: ReplaceParametersInPath<TPath>,
  options: HashNavigateOptions = {}
) {
  const { replace = false, notify = true, addNonce = false } = options;
  let url: string = path;
  if (addNonce) url += `/${++lastNonce}`;

  const location = { ...history.location, hash: `#${url}` };
  if (replace) history.replace(location, { replace });
  else history.push(location, { replace });

  NavigationEvents.publish("hashchange", { notify });
}

export function useQueryParams(parseFn = parseQuery) {
  const [querystring] = useState(getQueryString());
  return [parseFn(querystring)];
}

function parseQuery(querystring: string): Partial<Record<string, string>> {
  return Object.fromEntries(new URLSearchParams(querystring).entries());
}

export function getQueryString() {
  return history.location.search;
}

export function getQueryParams() {
  const params = parseQuery(getQueryString());
  if (Object.keys(params).length <= 0) return;
  return params;
}

export function getCurrentPath() {
  return history.location.path || "/";
}

export function getCurrentHash() {
  return history.location.hash;
}

export function getHomeRoute() {
  const homepage = Config.get<HomePage>("homepage-v2");
  if (!homepage) return "/notes";

  switch (homepage.type) {
    case "route":
      return `/${homepage.id}`;
    case "notebook":
      return `/notebooks/${homepage.id}`;
    case "tag":
      return `/tags/${homepage.id}`;
    case "color":
      return `/colors/${homepage.id}`;
    default:
      return "/notes";
  }
}

export function extendHomeRoute(route: string) {
  return `${getHomeRoute()}${route}`;
}

export function hardNavigate(route: string, search?: string) {
  history.hardNavigate(makeURL(route, getCurrentHash(), search));
}

/**
 * `route` as a location, keeping the current hash unless `route` or `hash`
 * names one, and the current query string unless `search` names one.
 */
export function makeURL(
  route: string,
  hash?: string,
  search?: string
): HistoryLocation {
  const url = new URL(route, "http://localhost");
  return {
    path: url.pathname,
    hash: url.hash || hash || getCurrentHash(),
    search: search || getQueryString()
  };
}

/** The current path, kept up to date across navigations. */
export function usePathname() {
  const [pathname, setPathname] = useState(getCurrentPath());
  useEffect(() => {
    const subscription = NavigationEvents.subscribe("popstate", () =>
      setPathname(getCurrentPath())
    );
    return () => {
      subscription.unsubscribe();
    };
  }, []);
  return pathname;
}
