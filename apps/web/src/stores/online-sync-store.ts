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

import createStore from "../common/store";
import { db } from "../common/db";
import BaseStore from "./index";
import { store as appStore } from "./app-store";

/** UI state of the optional online sync (local-only when not signed in). */
class OnlineSyncStore extends BaseStore<OnlineSyncStore> {
  /** Signed-in username, or undefined in local-only mode. */
  username: string | undefined = undefined;
  /** Whether this server offers online sync at all. */
  available = false;

  refresh = async () => {
    const state = await db.appoSync.getState();
    this.set({
      username: state?.token ? state.username : undefined,
      available: await db.appoSync.isAvailable()
    });
  };

  /** Call after signing in: starts syncing right away. */
  onSignedIn = async () => {
    await this.get().refresh();
    await appStore.get().sync({ type: "full" });
  };

  signOut = async () => {
    await db.appoSync.logout();
    await this.get().refresh();
  };
}

const [useStore, store] = createStore<OnlineSyncStore>(
  (set, get) => new OnlineSyncStore(set, get)
);
export { useStore, store };
