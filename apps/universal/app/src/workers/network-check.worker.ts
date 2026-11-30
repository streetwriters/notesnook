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

// The network-check worker, shared by web (a Vite worker) and desktop (a
// react-native-workers runtime). It polls the server until it answers and exposes
// that over comlink. A react-native-workers runtime has `fetch` through
// `withWorkers({ webGlobals: true })`.
//
// The main thread imports only the type below, which is erased, so `expose` runs
// only inside the worker.
import { expose } from "comlink";

const networkCheck = {
  /** Resolves true once the server answers, false after the last retry. */
  async waitForInternet(): Promise<boolean> {
    let retries = 3;
    while (retries-- > 0) {
      try {
        const response = await fetch("https://api.notesnook.com/health");
        if (response.ok) return true;
      } catch {
        // ignore
      }

      // wait a bit before trying again.
      await new Promise((resolve) => setTimeout(resolve, 2500));
    }
    return false;
  }
};

expose(networkCheck);
export type NetworkCheckModule = typeof networkCheck;
