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
import { useThemeColors } from "@notesnook/theme";
import React from "react";
import { View } from "react-native";
import { Radius, Spacing } from "../../../common/design/spacing";
import { SheetHeader } from "../../../components/sheets/sheet-header";
import AppIcon from "../../../components/ui/AppIcon";
import { Pressable } from "../../../components/ui/pressable";
import Paragraph from "../../../components/ui/typography/paragraph";
import { presentSheet } from "../../../services/event-manager";
import { sleep } from "../../../utils/time";

type PhotoSource = "gallery" | "camera";

type ProfilePhotoSheetProps = {
  close?: (ctx?: string) => void;
  onSelect: (source: PhotoSource) => void;
};

export function ProfilePhotoSheet({ close, onSelect }: ProfilePhotoSheetProps) {
  const { colors } = useThemeColors();

  const options: { source: PhotoSource; icon: string; title: string }[] = [
    { source: "gallery", icon: "image", title: strings.chooseFromGallery() },
    { source: "camera", icon: "camera", title: strings.takePhoto() }
  ];

  return (
    <View
      style={{
        paddingHorizontal: Spacing.LEVEL_2
      }}
    >
      <SheetHeader title={strings.profilePhoto()} />
      {options.map((option) => (
        <Pressable
          key={option.source}
          type="transparent"
          onPress={async () => {
            close?.();
            await sleep(400);
            onSelect(option.source);
          }}
          style={{
            flexDirection: "row",
            justifyContent: "flex-start",
            gap: Spacing.LEVEL_1_10,
            padding: Spacing.LEVEL_1,
            borderWidth: 0,
            borderRadius: Radius.XS
          }}
        >
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: Radius.XS,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.secondary.background
            }}
          >
            <AppIcon name={option.icon} iconFamily="notesnook" size={16} />
          </View>
          <Paragraph
            fontSize="MD"
            lineHeight="100%"
            color={colors.primary.heading}
          >
            {option.title}
          </Paragraph>
        </Pressable>
      ))}
    </View>
  );
}

ProfilePhotoSheet.present = (onSelect: ProfilePhotoSheetProps["onSelect"]) => {
  presentSheet({
    component: (_ref, close) => (
      <ProfilePhotoSheet close={close} onSelect={onSelect} />
    )
  });
};
