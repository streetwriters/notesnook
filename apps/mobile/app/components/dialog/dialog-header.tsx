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

import { Spacing } from "../../common/design/spacing";
import { useThemeColors } from "@notesnook/theme";
import React from "react";
import { Text, View, ViewStyle } from "react-native";
import { IconProps } from "../ui/AppIcon";
import { Button, ButtonProps } from "../ui/button";
import Heading from "../ui/typography/heading";
import Paragraph from "../ui/typography/paragraph";

type DialogHeaderProps = {
  icon?: string;
  iconFamily?: IconProps["iconFamily"];
  iconType?: "error" | "normal";
  title?: string;
  paragraph?: string;
  button?: ButtonProps;
  paragraphColor?: string;
  padding?: number;
  centered?: boolean;
  titlePart?: string;
  style?: ViewStyle;
};

const DialogHeader = ({
  title,
  paragraph,
  button,
  paragraphColor,
  padding,
  titlePart,
  style
}: DialogHeaderProps) => {
  const { colors } = useThemeColors();

  return (
    <>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: padding,
          ...style
        }}
      >
        <View
          style={{
            width: "100%"
          }}
        >
          <View
            style={{
              gap: Spacing.LEVEL_1
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center"
              }}
            >
              <Heading
                style={{ textAlign: "left" }}
                fontSize="LG"
                lineHeight="120%"
              >
                {title}
                {titlePart ? " " : null}
                {titlePart ? (
                  <Text style={{ color: colors.primary.accent }}>
                    {titlePart}
                  </Text>
                ) : null}
              </Heading>

              {button ? (
                <Button
                  style={{
                    borderRadius: 100,
                    paddingHorizontal: Spacing.LEVEL_3
                  }}
                  fontSize={13}
                  type={button.type || "secondary"}
                  height={30}
                  {...button}
                />
              ) : null}
            </View>

            {paragraph ? (
              <Paragraph
                style={{ textAlign: "left" }}
                fontSize="SM"
                lineHeight="130%"
                color={paragraphColor || colors.primary.paragraph}
              >
                {paragraph}
              </Paragraph>
            ) : null}
          </View>
        </View>
      </View>
    </>
  );
};

export default DialogHeader;
