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

import type { Updater, UpdaterEvents } from "../../../app/src/platform";
import { AppEventManager, AppEvents } from "../common/app-events";
import { appVersion } from "../utils/version";
import { getServiceWorkerVersion } from "../utils/service-worker-version";
import { config } from "./config";

// The web app updates through its service worker: a new worker waiting to
// activate is a downloaded update, and installing it is activating it.

const RELEASE_TRACK_COOKIE = "release-track";

function readReleaseTrack() {
  return document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${RELEASE_TRACK_COOKIE}=`))
    ?.split("=")
    .slice(1)
    .join("=");
}

function writeReleaseTrack(track: string) {
  document.cookie = `${RELEASE_TRACK_COOKIE}=${track}; Secure; Path=/; max-age=2147483647`;
}

export const updater: Updater = {
  isConfigured: () => "serviceWorker" in navigator,
  async check() {
    const releaseTrack = readReleaseTrack();
    if (releaseTrack) writeReleaseTrack(releaseTrack);
    AppEventManager.publish(AppEvents.checkingForUpdate);

    const registrations =
      (await navigator.serviceWorker?.getRegistrations()) || [];
    for (const registration of registrations) {
      await registration.update();
      if (registration.waiting) {
        const workerVersion = await getServiceWorkerVersion(
          registration.waiting
        );
        if (
          !workerVersion ||
          workerVersion.numerical <= appVersion.numerical ||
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
  },
  async download() {
    try {
      if (!("serviceWorker" in navigator)) return;
      const registration = await navigator.serviceWorker.ready;
      await registration.update();
    } catch (e) {
      console.error(e);
    }
  },
  async install() {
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
  },
  getAutoUpdates: async () => config.get("autoUpdates", true),
  async setAutoUpdates(enabled) {
    config.set("autoUpdates", enabled);
  },
  getReleaseTrack: async () =>
    readReleaseTrack() === "beta" ? "beta" : "stable",
  /**
   * Waits for the service worker to activate, then drops it and the cached
   * app and reloads the app from the other track.
   */
  async setReleaseTrack(track) {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (!registration) return;
    const worker =
      registration.active || registration.waiting || registration.installing;
    if (!worker) return;
    if (worker.state !== "activated")
      await new Promise<void>((resolve) => {
        worker.addEventListener("statechange", () => {
          if (worker.state === "activated") resolve();
        });
      });

    await registration.unregister();
    for (const key of await caches.keys()) await caches.delete(key);
    writeReleaseTrack(track);
    window.location.reload();
  },
  subscribe(events: UpdaterEvents) {
    const subscriptions = [
      AppEventManager.subscribe(AppEvents.checkingForUpdate, () =>
        events.onChecking?.()
      ),
      AppEventManager.subscribe(
        AppEvents.updateAvailable,
        (info: { version: string }) => events.onAvailable?.(info)
      ),
      AppEventManager.subscribe(AppEvents.updateNotAvailable, () =>
        events.onNotAvailable?.()
      ),
      AppEventManager.subscribe(
        AppEvents.updateDownloadProgress,
        (progress: { percent: number }) => events.onDownloadProgress?.(progress)
      ),
      AppEventManager.subscribe(
        AppEvents.updateDownloadCompleted,
        (info: { version: string }) => events.onDownloaded?.(info)
      ),
      AppEventManager.subscribe(AppEvents.updateError, (error: string) =>
        events.onError?.(error)
      )
    ];
    return () => subscriptions.forEach((s) => s.unsubscribe());
  }
};
