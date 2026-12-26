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

/* Finishes the sign-in chosen on the start screen. */

import { db } from "./db";
import { useKeyStore } from "../interfaces/key-store";
import {
  DEFAULT_JOURNAL_NAME,
  useStore as useOnlineSyncStore
} from "../stores/online-sync-store";
import { showOnlineSyncDialog } from "../dialogs/online-sync-dialog";
import { discardOnlineAccess } from "./online-access";
import { showToast } from "../utils/toast";
import { takeStartSignIn } from "./start-sign-in-state";
import {
  createJournal,
  listJournals,
  switchJournal,
  updateJournal
} from "./journals";
export { hasStartSignIn } from "./start-sign-in-state";

/** Runs once the app has opened: signs in, or creates the admin account. */
export async function runStartSignIn() {
  const job = takeStartSignIn();
  if (!job) return;
  const store = useOnlineSyncStore.getState();
  if (job.kind === "authenticated") {
    try {
      const previous = await db.appoSync.getState();
      if (
        previous?.username === job.session.username &&
        previous.dataKey !== job.session.dataKey
      ) {
        // A reset creates a new vault. Keep old device copies separate so
        // their contents cannot be uploaded into the new online vault.
        const journals = await listJournals();
        for (const journal of journals) {
          if (journal.online?.username === job.session.username)
            await updateJournal(journal.id, { online: undefined, localExplicit: true });
        }
        const id = await createJournal(DEFAULT_JOURNAL_NAME, job.session, false, undefined, true);
        await switchJournal(id);
        return;
      }
      await db.appoSync.acceptAuthenticatedSession(job.session);
      await store.onSignedIn("login");
    } catch (error) {
      await discardOnlineAccess(job.session.token);
      showToast(
        "error",
        error instanceof Error ? error.message : String(error)
      );
      await useKeyStore.getState().relock("switch");
    }
    return;
  }
  let password = job.password;
  let result: "signup" | "login" | "recover" | false = false;

  if (job.kind === "first") {
    result = await showOnlineSyncDialog("signup", {
      firstAccess: job
    });
  } else {
    try {
      await db.appoSync.login(job.email, job.password, false);
      result = "login";
    } catch (e) {
      result = await showOnlineSyncDialog("login", {
        email: job.email,
        initialError: `${
          e instanceof Error ? e.message : String(e)
        }. Check your e-mail and password and try again.`,
        onPassword: (p) => (password = p)
      });
    }
  }

  // Keep the device's lock in step with the password that worked.
  if (password !== job.password) {
    await useKeyStore
      .getState()
      .changeCredential(
        { type: "password", id: "password", password: job.password },
        { type: "password", id: "password", password }
      )
      .catch(() => undefined);
  }

  if (result) await store.onSignedIn(result);
  if (!useOnlineSyncStore.getState().journalName)
    await useOnlineSyncStore.getState().setJournalName(DEFAULT_JOURNAL_NAME);
}
