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

import { strings } from "@notesnook/intl";
import React, { useState } from "react";
import { presentSheet } from "../../../services/event-manager";
import SettingsService from "../../../services/settings";
import { useSettingStore } from "../../../stores/use-setting-store";
import { OptionSheet } from "../option-sheet";

const OPTIONS = [-1, 0, 1, 5, 15, 30];

const formatValue = (item: number) => {
  return item === -1
    ? strings.never()
    : item === 0
      ? strings.immediately()
      : item === 1
        ? strings.minutes(1)
        : strings.minutes(item);
};

type AppLockTimeoutProps = {
  close?: (ctx?: string) => void;
};

function AppLockTimeout({ close }: AppLockTimeoutProps) {
  const [currentValue, setCurrentValue] = useState(
    useSettingStore.getState().settings.appLockTimer
  );

  const onChange = async (item: number) => {
    SettingsService.set({ appLockTimer: item });
    setCurrentValue(item);
    close?.();
  };

  return (
    <OptionSheet
      title={strings.appLockTimeout()}
      description={strings.appLockTimeoutDesc()}
      icon="clock"
      options={OPTIONS}
      value={currentValue}
      formatOption={formatValue}
      onChange={onChange}
    />
  );
}

AppLockTimeout.present = () => {
  presentSheet({
    component: (_ref, close) => <AppLockTimeout close={close} />
  });
};

export default AppLockTimeout;
