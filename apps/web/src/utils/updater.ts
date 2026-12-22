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

import { AppEventManager, AppEvents } from "../common/app-events";
import { desktop } from "../common/desktop-bridge";
import { appVersion, getServiceWorkerVersion } from "./version";

export async function checkForUpdate(checkOnDesktop = true) {
  if (IS_DESKTOP_APP && checkOnDesktop) {
    await desktop?.updater.check.query().catch(console.error);
  }

  if (!IS_DESKTOP_APP) {
    const releaseTrack = document.cookie.split("; ")
    .find((row) => row.startsWith(`release-track=`))
    ?.split("=").slice(1).join("=")
    if (releaseTrack){
      document.cookie = `release-track=${releaseTrack}; Secure; Path=/; max-age=2147483647`;
    }
    AppEventManager.publish(AppEvents.checkingForUpdate);

    const registrations =
      (await navigator.serviceWorker?.getRegistrations()) || [];
    for (const registration of registrations) {
      await registration.update();
      if (registration.waiting) {
        const workerVersion = await getServiceWorkerVersion(
          registration.waiting
        );
        const isNewer = workerVersion?.appoVersion && appVersion.appoVersion
          ? Number(workerVersion.appoVersion.replace(/\./g, "")) >
            Number(appVersion.appoVersion.replace(/\./g, ""))
          : !!workerVersion && workerVersion.numerical > appVersion.numerical;
        if (
          !workerVersion ||
          !isNewer ||
          workerVersion.hash === appVersion.hash
        ) {
          registration.waiting.postMessage({ type: "SKIP_WAITING" });
          continue;
        }

        AppEventManager.publish(AppEvents.updateDownloadCompleted, {
          version: workerVersion.formatted
        });
        return;
      }
    }

    AppEventManager.publish(AppEvents.updateNotAvailable);
  }
}

export async function downloadUpdate() {
  if (IS_DESKTOP_APP) await desktop?.updater.download.query();
  else {
    console.log("Force updating");
    try {
      if (!("serviceWorker" in navigator)) return;
      const registration = await navigator.serviceWorker.ready;
      await registration.update();
    } catch (e) {
      console.error(e);
    }
  }
}

export async function installUpdate() {
  if (IS_DESKTOP_APP) await desktop?.updater.install.query();
  else {
    const registrations =
      (await navigator.serviceWorker?.getRegistrations()) || [];
    for (const registration of registrations) {
      if (registration.waiting) {
        registration.waiting.addEventListener("statechange", () => {
          const worker =
            registration.active ||
            registration.waiting ||
            registration.installing;
          if (worker?.state === "activated") {
            window.location.reload();
          }
        });
        registration.waiting.postMessage({ type: "SKIP_WAITING" });
      }
    }
  }
}
