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

import { AVAILABLE_LANGUAGES, strings } from "@notesnook/intl";
import React from "react";
import RNRestart from "react-native-restart";
import { initLocale } from "../../../common/locale";
import { eSendEvent, presentSheet } from "../../../services/event-manager";
import SettingsService from "../../../services/settings";
import { useSettingStore } from "../../../stores/use-setting-store";
import { eCloseSimpleDialog } from "../../../utils/events";
import { presentDialog } from "../../dialog/functions";
import { OptionSheet } from "../option-sheet";

const AUTO = "auto";

export const formatAppLanguage = (code?: string) => {
  if (!code || code === AUTO) return strings.auto();
  const language = AVAILABLE_LANGUAGES.find((l) => l.code === code);
  return language ? `${language.label} (${language.nativeLabel})` : code;
};

type AppLanguageProps = {
  close?: (ctx?: string) => void;
};

function AppLanguage({ close }: AppLanguageProps) {
  const currentValue = useSettingStore(
    (state) => state.settings.appLanguage || AUTO
  );

  const onChange = (code: string) => {
    const currentLanguage =
      useSettingStore.getState().settings.appLanguage || "";
    const newLanguage = code === AUTO ? "" : code;
    close?.();
    if (newLanguage === currentLanguage) return;

    setTimeout(() => {
      presentDialog({
        title: strings.changeLanguage(),
        paragraph: strings.restartAppToApplyChanges(),
        positiveText: strings.restartNow(),
        negativeText: strings.cancel(),
        positivePress: async () => {
          eSendEvent(eCloseSimpleDialog);
          SettingsService.setProperty("appLanguage", newLanguage);
          initLocale();
          // restarting early causes appLanguage value to not get saved.
          setTimeout(() => RNRestart.restart(), 100);
          return true;
        }
      });
    }, 300);
  };

  return (
    <OptionSheet
      title={strings.selectLanguage()}
      description={strings.changeLanguage()}
      icon="translate"
      iconFamily="material"
      options={[AUTO, ...AVAILABLE_LANGUAGES.map((language) => language.code)]}
      value={currentValue}
      formatOption={formatAppLanguage}
      onChange={onChange}
    />
  );
}

AppLanguage.present = () => {
  presentSheet({
    component: (_ref, close) => <AppLanguage close={close} />
  });
};

export default AppLanguage;
