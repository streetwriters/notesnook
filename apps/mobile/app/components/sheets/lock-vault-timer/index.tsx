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
import { db } from "../../../common/database";
import { presentSheet } from "../../../services/event-manager";
import { useSettingStore } from "../../../stores/use-setting-store";
import { OptionSheet } from "../option-sheet";

const OPTIONS = [
  1000 * 60 * 1,
  1000 * 60 * 5,
  1000 * 60 * 10,
  1000 * 60 * 15,
  1000 * 60 * 30,
  1000 * 60 * 45,
  1000 * 60 * 60,
  -1
];

const formatValue = (item: number) => {
  return item === -1
    ? strings.never()
    : item < 1000 * 60 * 60
      ? strings.minutes(item / (1000 * 60))
      : strings.hours(item / (1000 * 60 * 60));
};

type LockVaultTimerProps = {
  close?: (ctx?: string) => void;
};

function LockVaultTimer({ close }: LockVaultTimerProps) {
  const [currentValue, setCurrentValue] = useState(
    useSettingStore.getState().vaultLockAfter
  );

  const onChange = async (item: number) => {
    await db.settings.setVaultLockAfter(item);
    useSettingStore.setState({
      vaultLockAfter: item
    });
    setCurrentValue(item);
    close?.();
  };

  return (
    <OptionSheet
      title={strings.lockVaultAfter()}
      description={strings.lockVaultAfterDesc()}
      icon="clock"
      options={OPTIONS}
      value={currentValue}
      formatOption={formatValue}
      onChange={onChange}
    />
  );
}

LockVaultTimer.present = () => {
  presentSheet({
    component: (_ref, close) => <LockVaultTimer close={close} />
  });
};

export default LockVaultTimer;
