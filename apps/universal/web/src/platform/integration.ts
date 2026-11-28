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

import type {
  DesktopIntegration,
  Integration
} from "../../../app/src/platform";
import { config } from "./config";

// The desktop integration settings (tray, privacy mode, proxy, zoom…) don't
// exist on the web; their settings are hidden there.
function unavailable(name: string): never {
  throw new Error(`integration.${name} is not available on the web`);
}

let scheme: MediaQueryList | undefined;
function colorScheme() {
  return (scheme ??= window.matchMedia("(prefers-color-scheme: dark)"));
}

export const integration: Integration = {
  isFlatpak: async () => false,
  isSnap: async () => false,
  isPortable: async () => false,
  getDesktopIntegration: async () =>
    config.get<DesktopIntegration>("desktopIntegration", {}),
  setDesktopIntegration: async () => unavailable("setDesktopIntegration"),
  getPrivacyMode: async () => false,
  setPrivacyMode: async () => unavailable("setPrivacyMode"),
  getCustomDns: async () => false,
  setCustomDns: async () => unavailable("setCustomDns"),
  getZoomFactor: async () => 1,
  setZoomFactor: async () => unavailable("setZoomFactor"),
  getProxyRules: async () => "",
  setProxyRules: async () => unavailable("setProxyRules"),
  getBackupDirectory: async () => "",
  selectBackupDirectory: async () => unavailable("selectBackupDirectory"),
  async setAppLanguage() {},
  async changeTheme() {},
  getSystemTheme: async () => (colorScheme().matches ? "dark" : "light"),
  onSystemThemeChanged(handler) {
    const listener = (event: MediaQueryListEvent) =>
      handler(event.matches ? "dark" : "light");
    colorScheme().addEventListener("change", listener);
    return () => colorScheme().removeEventListener("change", listener);
  },
  onOpenLink: () => () => {},
  onLaunchRequest: () => () => {},
  async start() {},
  async beep() {}
};
