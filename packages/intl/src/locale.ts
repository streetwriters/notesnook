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

import { i18n as defaultI18n, type Messages } from "@lingui/core";
import { setI18nGlobal } from "./setup";
import { AVAILABLE_LANGUAGES, getSupportedLocale } from "./languages";
import { localeMap as webLocaleMap } from "./generated/locale-map";
import { localeMap as mobileLocaleMap } from "./generated/loaders.mobile";

export function resolveTargetLocale(
  savedLanguage: string | null | undefined,
  systemLocale: string
): string {
  if (
    savedLanguage &&
    AVAILABLE_LANGUAGES.some((l) => l.code === savedLanguage)
  ) {
    return savedLanguage;
  }

  return getSupportedLocale(systemLocale);
}

function getLocaleMessagesSync(lang: string): Messages {
  const loader = mobileLocaleMap[lang] || mobileLocaleMap.en;
  return loader();
}

async function getLocaleMessages(lang: string): Promise<Messages> {
  const loader = webLocaleMap[lang] || webLocaleMap.en;
  const mod = await loader();
  return "default" in mod ? mod.default.messages : mod.messages;
}

/** The app's display name, shown instead of the upstream "Notesnook". */
export const APP_NAME = "Appojournal";

/**
 * Replaces the upstream product name in every translated message. Doing it
 * here, after compilation, keeps the translation catalogs untouched so they
 * can still be merged from upstream.
 */
export function rebrandMessages(messages: Messages): Messages {
  const rename = (value: unknown): unknown =>
    typeof value === "string"
      ? value.replace(/Notesnook/g, APP_NAME)
      : Array.isArray(value)
      ? value.map(rename)
      : value;
  const result: Messages = {};
  for (const key in messages)
    result[key] = rename(messages[key]) as Messages[string];
  return result;
}

export type InitLocaleOptions = {
  getSavedLocale?: () => string | null | undefined;
  systemLocale: string;
};

export type InitLocaleSyncOptions = InitLocaleOptions;

function resolveLocale(options: InitLocaleOptions): string {
  const saved = options.getSavedLocale?.();
  const targetLang = resolveTargetLocale(saved, options.systemLocale);
  console.info(
    `[locale] initialized target="${targetLang}" (saved="${saved}", system="${options.systemLocale}")`
  );
  return targetLang;
}

function activateLocale(targetLang: string) {
  defaultI18n.activate(targetLang);
  setI18nGlobal(defaultI18n);
}

export function initLocaleSync(options: InitLocaleOptions): string {
  const targetLang = resolveLocale(options);
  const messages = rebrandMessages(getLocaleMessagesSync(targetLang));
  defaultI18n.load({ [targetLang]: messages });
  activateLocale(targetLang);
  return targetLang;
}

export async function initLocale(options: InitLocaleOptions): Promise<string> {
  const targetLang = resolveLocale(options);
  const messages = rebrandMessages(await getLocaleMessages(targetLang));
  defaultI18n.load({ [targetLang]: messages });
  activateLocale(targetLang);
  return targetLang;
}
