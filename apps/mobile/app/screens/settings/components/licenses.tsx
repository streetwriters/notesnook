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
import { Spacing } from "../../../common/design/spacing";
import { LegendList } from "@legendapp/list";
import { useThemeColors } from "@notesnook/theme";
import React from "react";
import { Linking, Platform } from "react-native";
import { Pressable } from "../../../components/ui/pressable";
import Heading from "../../../components/ui/typography/heading";
import Paragraph from "../../../components/ui/typography/paragraph";
import { LICENSES } from "./license-data";

type LicenseEntry = {
  name: string;
  licenseType: string;
  author: string;
  link: string;
};

export const Licenses = () => {
  const { colors } = useThemeColors("base");
  const items =
    Platform.OS === "ios"
      ? LICENSES.filter((l) => l.name.indexOf("android") === -1)
      : LICENSES;

  const renderItem = React.useCallback(
    ({ item }: { item: LicenseEntry }) => (
      <Pressable
        key={item.name}
        style={{
          alignItems: "flex-start",
          gap: 2,
          paddingHorizontal: Spacing.LEVEL_3,
          paddingVertical: Spacing.LEVEL_2,
          borderBottomWidth: 1,
          borderBottomColor: colors.primary.separator,
          borderRadius: 0
        }}
        onPress={() => {
          if (!item.link) return;
          Linking.openURL(item.link).catch(() => {
            /* empty */
          });
        }}
      >
        <Heading fontSize="SM" lineHeight="120%">
          {item.name}
        </Heading>
        <Paragraph fontSize="SM" lineHeight="120%">
          {item.licenseType} | {item.author?.split("<")[0]}
        </Paragraph>
      </Pressable>
    ),
    [colors.primary.border]
  );
  return (
    <LegendList
      data={items}
      style={{
        width: "100%"
      }}
      contentContainerStyle={{ paddingBottom: Spacing.LEVEL_3 }}
      renderItem={renderItem}
    />
  );
};
