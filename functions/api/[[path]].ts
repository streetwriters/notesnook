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

// Cloudflare Pages Function: every request under /api/ goes to the
// Appojournal sync server in servers/sync. The bindings (DB = D1 database,
// FILES = R2 bucket) and the optional alert variables (ALERT_EMAIL_TO,
// RESEND_API_KEY) are set in the Cloudflare Pages project settings.
import { Env, handleApi } from "../../servers/sync/src/index";

export const onRequest = (context: {
  request: Request;
  env: Env;
  waitUntil: (promise: Promise<unknown>) => void;
}) =>
  handleApi(context.request, context.env, (p) => context.waitUntil(p));
