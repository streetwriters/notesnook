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

// Where Appojournal lives. Every "help", "source code", "report an issue"
// or "license" link in the app points here instead of the Notesnook
// websites, which this fork does not use.
export const REPO_URL = "https://github.com/informaticaetica/appoknox";
export const ISSUES_URL = `${REPO_URL}/issues`;
export const NEW_ISSUE_URL = `${REPO_URL}/issues/new`;
export const DOCS_URL = `${REPO_URL}#readme`;
export const SECURITY_URL = `${REPO_URL}/blob/master/SECURITY.md`;
export const LICENSE_URL = `${REPO_URL}/blob/master/LICENSE`;
// Appojournal is a fork of Notesnook (GPL-3.0); credit the original project.
export const UPSTREAM_URL = "https://github.com/streetwriters/notesnook";

/** Opens a new GitHub issue, optionally prefilled with a title and body. */
export function openNewIssue(title?: string, body?: string) {
  const url = new URL(NEW_ISSUE_URL);
  if (title) url.searchParams.set("title", title);
  if (body) url.searchParams.set("body", body);
  window.open(url.toString(), "_blank", "noopener");
}
