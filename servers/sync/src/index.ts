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

import * as alerts from "./alerts";
import * as auth from "./auth";
import { handleBetterAuth, initBetterAuth, syncAuthAccounts } from "./better-auth";
import { init } from "./db";
import * as files from "./files";
import * as spaces from "./spaces";
import * as shares from "./shares";
import * as verify from "./verify";
import * as admin from "./admin";
import * as backups from "./backups";
import * as invites from "./invites";
import * as sync from "./sync";
import { requestUserRecovery, sendUserRecovery } from "./user-recovery";
import { Env } from "./types";
import { HttpError, errorResponse, json } from "./util";

export type { Env } from "./types";

/** Handles every request under /api/. */
export async function handleApi(
  request: Request,
  env: Env,
  waitUntil?: alerts.WaitUntil
): Promise<Response> {
  try {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "");
    const method = request.method;

    // Lets the app check whether this server offers sync, without a database.
    if (path === "/api/health" && method === "GET")
      return json({
        ok: true,
        sync: !!env.DB,
        files: !!env.FILES,
        alerts: alerts.alertsEnabled(env),
        verifyEmail: verify.verificationEnabled(env),
        admin: admin.adminEmails(env).length > 0
      });

    const secret = await init(env.DB);
    const db = env.DB!;
    await initBetterAuth(db, secret);
    const syncAfter = async (result: Response) => {
      if (result.ok) await syncAuthAccounts(db);
      return result;
    };

    switch (`${method} ${path}`) {
      case "GET /api/auth/params":
        return await auth.params(db, secret, url);
      case "POST /api/auth/register":
        return await syncAfter(await auth.register(db, secret, env, request, waitUntil));
      case "POST /api/auth/email-code":
        return await verify.sendCode(
          db,
          secret,
          env,
          request,
          await auth.ipKey(request, secret)
        );
      case "POST /api/auth/recovery-email":
        return await requestUserRecovery(db, secret, env, request, waitUntil);
      case "POST /api/auth/first-access":
        return await admin.firstAccess(db, secret, env, request);
      case "PUT /api/admin/users":
        return await syncAfter(await admin.setAccess(db, env, request));
      case "POST /api/admin/user-recovery":
        return await sendUserRecovery(db, secret, env, request);
      case "GET /api/admin/backups":
        return await backups.backupSettings(db, env, request);
      case "PUT /api/admin/backups":
        return await backups.updateBackupSettings(db, env, request);
      case "POST /api/admin/backups":
        return await backups.manualBackup(db, env, request);
      case "GET /api/admin/users":
        return await admin.listUsers(db, env, request);
      case "GET /api/admin/invites":
        return await invites.listInvites(db, env, request);
      case "POST /api/admin/invites":
        return await invites.addInvite(db, secret, env, request);
      case "POST /api/admin/invites/resend":
        return await invites.addInvite(db, secret, env, request, true);
      case "DELETE /api/admin/invites":
        return await invites.removeInvite(db, env, request, url);
      case "DELETE /api/admin/users":
        return await syncAfter(await admin.deleteUser(db, env, request, url));
      case "POST /api/auth/login":
        return await auth.login(
          db,
          secret,
          env,
          request,
          "password",
          waitUntil
        );
      case "POST /api/auth/recover":
        return await auth.login(
          db,
          secret,
          env,
          request,
          "recovery",
          waitUntil
        );
      case "POST /api/alerts/unlock":
        return await alerts.unlock(db, env, request, waitUntil);
      case "POST /api/auth/logout":
        return await auth.logout(db, request);
      case "GET /api/account":
        return await auth.account(db, env, request);
      case "PUT /api/account/password":
        return await syncAfter(await auth.changePassword(db, secret, env, request));
      case "PUT /api/account/keys":
        return await auth.setKeys(db, request);
      case "GET /api/users/key":
        return await auth.publicKey(db, request, url);
      case "GET /api/shares":
        return await shares.mine(db, request);
      case "POST /api/shares/accept":
        return await shares.accept(db, request);
      case "POST /api/shares/leave":
        return await shares.leave(db, request);
      case "DELETE /api/account":
        return await syncAfter(await auth.deleteAccount(db, env, request));
      case "POST /api/sync/push":
        return await sync.push(db, env, request, url);
      case "GET /api/sync/pull":
        return await sync.pull(db, request, url);
      case "GET /api/spaces":
        return await spaces.list(db, request);
    }

    if (path.startsWith("/api/auth/"))
      return await handleBetterAuth(db, request, path);

    const backupDownload = /^\/api\/admin\/backups\/([^/]+)\/download$/.exec(path);
    if (backupDownload && method === "GET")
      return await backups.downloadBackup(db, env, request, backupDownload[1]);

    const space = /^\/api\/spaces\/([^/]+)$/.exec(path);
    if (space) {
      if (method === "PUT") return await spaces.put(db, request, space[1]);
      if (method === "DELETE")
        return await spaces.remove(db, request, space[1]);
    }

    const spaceAction = /^\/api\/spaces\/([^/]+)\/(reset|shares)$/.exec(path);
    if (spaceAction) {
      const [, id, action] = spaceAction;
      if (action === "reset" && method === "POST")
        return await shares.reset(db, request, id);
      if (action === "shares" && method === "GET")
        return await shares.members(db, request, id);
      if (action === "shares" && method === "POST")
        return await shares.invite(db, request, id);
      if (action === "shares" && method === "DELETE")
        return await shares.removeMember(db, request, id, url);
    }

    const file = /^\/api\/files\/([^/]+)$/.exec(path);
    if (file) {
      if (method === "PUT")
        return await files.upload(db, env, request, file[1]);
      if (method === "GET")
        return await files.download(db, env, request, file[1]);
      if (method === "DELETE")
        return await files.remove(db, env, request, file[1]);
    }
    throw new HttpError(404, "not_found");
  } catch (e) {
    return errorResponse(e);
  }
}
