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

import { DATE_FORMATS } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import dayjs from "dayjs";
import React, { useState } from "react";
import { db } from "../../../common/database";
import { presentSheet } from "../../../services/event-manager";
import { useSettingStore } from "../../../stores/use-setting-store";
import { OptionSheet } from "../option-sheet";

type DateFormatProps = {
  close?: (ctx?: string) => void;
};

function DateFormat({ close }: DateFormatProps) {
  const [currentValue, setCurrentValue] = useState(db.settings.getDateFormat());

  const onChange = async (item: string) => {
    await db.settings.setDateFormat(item);
    useSettingStore.setState({
      dateFormat: item
    });
    setCurrentValue(item);
    close?.();
  };

  return (
    <OptionSheet
      title={strings.dateFormat()}
      description={strings.dateFormatDesc()}
      icon="calendar-day"
      options={DATE_FORMATS}
      value={currentValue}
      formatOption={(item) => dayjs().format(item)}
      formatOptionDescription={(item) => item}
      onChange={onChange}
    />
  );
}

DateFormat.present = () => {
  presentSheet({
    component: (_ref, close) => <DateFormat close={close} />
  });
};

export default DateFormat;
