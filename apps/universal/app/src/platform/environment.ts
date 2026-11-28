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

export type Platform = "web" | "desktop";
export type OperatingSystem =
  | "macOS"
  | "Windows"
  | "Linux"
  | "iOS"
  | "Android"
  | null;

export interface Environment {
  platform: Platform;
  isDesktopApp: boolean;
  isTesting: boolean;
  readonly isTestingPro?: boolean;
  confirmInTesting?: (message: string) => void;
  isDev: boolean;
  isBeta: boolean;
  appTitle: string;
  version: string;
  gitHash: string;
  os: OperatingSystem;
  isMacStoreApp: boolean;
  hasNativeTitlebar: boolean;
  backupsDirectory: string;
  tempDirectory: string;
  locale: string | undefined;
  /** Server URLs this build was configured with, overriding the defaults. */
  hosts?: Partial<Record<string, string>>;
  features: Record<
    | "opfs"
    | "cache"
    | "indexedDB"
    | "clonableCryptoKey"
    | "applePaySupported"
    | "transferableStreams"
    | "print",
    boolean
  >;
  describe(): string;
}
