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

import { isFeatureAvailable } from "@notesnook/common";
import { TrashCleanupInterval } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React, { useState } from "react";
import { db } from "../../../common/database";
import { presentSheet, ToastManager } from "../../../services/event-manager";
import PaywallSheet from "../paywall";
import { OptionSheet } from "../option-sheet";

const OPTIONS = [-1, 1, 7, 30, 365] as TrashCleanupInterval[];

const formatValue = (item: TrashCleanupInterval) => {
  return item === -1
    ? strings.never()
    : item === 1
      ? strings.reminderRecurringMode.day()
      : strings.days(item);
};

type TrashIntervalProps = {
  close?: (ctx?: string) => void;
};

function TrashInterval({ close }: TrashIntervalProps) {
  const { colors } = useThemeColors();
  const [currentValue, setCurrentValue] = useState(
    db.settings.getTrashCleanupInterval()
  );

  const onChange = async (item: TrashCleanupInterval) => {
    const disableTrashFeature = await isFeatureAvailable("disableTrashCleanup");
    if (!disableTrashFeature.isAllowed) {
      ToastManager.show({
        message: disableTrashFeature.error,
        type: "info",
        actionText: strings.upgrade(),
        func: () => {
          PaywallSheet.present(disableTrashFeature);
        }
      });
    }
    db.settings.setTrashCleanupInterval(item);
    setCurrentValue(item);
    close?.();
  };

  return (
    <OptionSheet
      title={strings.clearTrashInterval()}
      description={strings.clearTrashIntervalDesc()}
      icon="trash-simple"
      iconColor={colors.static.red}
      options={OPTIONS}
      value={currentValue}
      formatOption={formatValue}
      onChange={onChange}
    />
  );
}

TrashInterval.present = () => {
  presentSheet({
    component: (_ref, close) => <TrashInterval close={close} />
  });
};

export default TrashInterval;
