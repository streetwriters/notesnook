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

import { SortOptions } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import React, { useState } from "react";
import { View } from "react-native";
import { Spacing } from "../../../common/design/spacing";
import { presentSheet } from "../../../services/event-manager";
import Heading from "../../ui/typography/heading";
import { SortOption } from "../sort/sort-option";

const getOptions = () => [
  {
    sortBy: "filename" as const,
    title: strings.name(),
    asc: strings.aToZ(),
    desc: strings.zToA()
  },
  {
    sortBy: "size" as const,
    title: strings.size(),
    asc: strings.smallestFirst(),
    desc: strings.largestFirst()
  },
  {
    sortBy: "dateUploaded" as const,
    title: strings.dateUploaded(),
    asc: strings.oldestFirst(),
    desc: strings.newestFirst()
  }
];

type AttachmentSortSheetProps = {
  options: SortOptions;
  onChange: (options: SortOptions) => void;
};

export default function AttachmentSortSheet({
  options,
  onChange
}: AttachmentSortSheetProps) {
  const [current, setCurrent] = useState(options);

  const update = (next: SortOptions) => {
    setCurrent(next);
    onChange(next);
  };

  return (
    <View style={{ paddingHorizontal: Spacing.LEVEL_2, gap: Spacing.LEVEL_2 }}>
      <Heading fontSize="LG">{strings.sortBy()}</Heading>
      {getOptions().map((option) => (
        <SortOption
          key={option.sortBy}
          title={option.title}
          selected={current.sortBy === option.sortBy}
          direction={current.sortDirection}
          ascendingTitle={option.asc}
          descendingTitle={option.desc}
          bordered
          onSelect={() => update({ ...current, sortBy: option.sortBy })}
          onChangeDirection={(sortDirection) =>
            update({ ...current, sortDirection })
          }
        />
      ))}
    </View>
  );
}

AttachmentSortSheet.present = (
  options: SortOptions,
  onChange: (options: SortOptions) => void
) => {
  presentSheet({
    component: <AttachmentSortSheet options={options} onChange={onChange} />
  });
};
