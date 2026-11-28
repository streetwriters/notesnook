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

import platform from "platform";
import type { Environment, OperatingSystem } from "../../../app/src/platform";
import { isFeatureSupported } from "../utils/feature-check";
import { appVersion } from "../utils/version";

function detectOs(): OperatingSystem {
  const userAgent = window.navigator.userAgent,
    platform = window.navigator.platform,
    macosPlatforms = ["Macintosh", "MacIntel", "MacPPC", "Mac68K"],
    windowsPlatforms = ["Win32", "Win64", "Windows", "WinCE"],
    iosPlatforms = ["iPhone", "iPad", "iPod"];

  if (macosPlatforms.indexOf(platform) !== -1) return "macOS";
  if (iosPlatforms.indexOf(platform) !== -1) return "iOS";
  if (windowsPlatforms.indexOf(platform) !== -1) return "Windows";
  if (/Android/.test(userAgent)) return "Android";
  if (/Linux/.test(platform)) return "Linux";
  return null;
}

const os = detectOs();

export const environment: Environment = {
  platform: "web",
  isDesktopApp: false,
  isTesting: IS_TESTING,
  get isTestingPro() {
    return IS_TESTING && "isPro" in window;
  },
  confirmInTesting(message) {
    window.confirm(message);
  },
  isDev: import.meta.env.DEV,
  isBeta: appVersion.isBeta,
  appTitle: APP_TITLE,
  version: appVersion.formatted,
  gitHash: appVersion.hash,
  os,
  isMacStoreApp: false,
  hasNativeTitlebar: true,
  backupsDirectory: "",
  tempDirectory: "",
  get locale() {
    return navigator.language;
  },
  features: {
    get opfs() {
      return isFeatureSupported("opfs");
    },
    get cache() {
      return isFeatureSupported("cache");
    },
    get indexedDB() {
      return isFeatureSupported("indexedDB");
    },
    get clonableCryptoKey() {
      return isFeatureSupported("clonableCryptoKey");
    },
    get applePaySupported() {
      return isFeatureSupported("applePaySupported");
    },
    get transferableStreams() {
      return isFeatureSupported("transferableStreams");
    },
    print: true
  },
  hosts: {
    API_HOST: import.meta.env.NN_API_HOST,
    AUTH_HOST: import.meta.env.NN_AUTH_HOST,
    SSE_HOST: import.meta.env.NN_SSE_HOST,
    ISSUES_HOST: import.meta.env.NN_ISSUES_HOST,
    SUBSCRIPTIONS_HOST: import.meta.env.NN_SUBSCRIPTIONS_HOST,
    MONOGRAPH_HOST: import.meta.env.NN_MONOGRAPH_HOST,
    NOTESNOOK_HOST: import.meta.env.NN_NOTESNOOK_HOST
  },
  describe() {
    return `OS: ${platform.os}
Browser: ${platform.name} ${platform.version}`;
  }
};
