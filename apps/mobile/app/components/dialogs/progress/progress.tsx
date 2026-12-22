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
import React, { useEffect } from "react";
import { View } from "react-native";
import { PROGRESS_EVENTS } from ".";
import { Radius, Spacing } from "../../../common/design/spacing";
import { eSubscribeEvent } from "../../../services/event-manager";
import { AppFontSize } from "../../../utils/size";
import { Dialog } from "../../dialog";
import BaseDialog from "../../dialog/base-dialog";
import DialogContainer from "../../dialog/dialog-container";
import { Button } from "../../ui/button";
import { ProgressBarComponent } from "../../ui/svg/lazy";
import Heading from "../../ui/typography/heading";
import Paragraph from "../../ui/typography/paragraph";

export type ProgressOptions = {
  progress?: string;
  cancelCallback?: () => void;
  title?: string;
  paragraph?: string;
  fillBackground?: boolean;
  canHideProgress?: boolean;
  icon?: string;
};

export default function Progress() {
  const { colors } = useThemeColors();
  const [progress, setProgress] = React.useState<string | undefined>();
  const [visible, setVisible] = React.useState(false);
  const cancelCallback = React.useRef<() => void>(undefined);
  const [data, setData] = React.useState<{
    title?: string;
    paragraph?: string;
    fillBackground?: boolean;
    canHideProgress?: boolean;
    icon?: string;
  }>();

  useEffect(() => {
    const events = [
      eSubscribeEvent(PROGRESS_EVENTS.start, (options: ProgressOptions) => {
        setProgress(options.progress);
        cancelCallback.current = options.cancelCallback;

        setData({
          ...options
        });
        setVisible(true);
      }),
      eSubscribeEvent(PROGRESS_EVENTS.end, () => {
        setProgress(undefined);
        setVisible(false);
        setData(undefined);
        cancelCallback.current?.();
        cancelCallback.current = undefined;
      }),
      eSubscribeEvent(PROGRESS_EVENTS.update, (options: ProgressOptions) => {
        setProgress(options.progress);
        if (options.cancelCallback) {
          cancelCallback.current = options.cancelCallback;
        }

        const data: ProgressOptions = {};
        if (options.title) data.title = options.title;
        if (options.paragraph) data.paragraph = options.paragraph;
        if (options.fillBackground)
          data.fillBackground = options.fillBackground;
        if (options.icon) {
          data.icon = options.icon;
        }

        setData((current) => {
          return {
            ...current,
            ...data
          };
        });
      })
    ];
    return () => {
      events.forEach((event) => event?.unsubscribe());
      cancelCallback.current = undefined;
    };
  }, []);

  return !visible ? null : (
    <BaseDialog
      background={data?.fillBackground ? colors.primary.background : undefined}
      visible
    >
      <DialogContainer
        width={data?.fillBackground ? 260 : undefined}
        style={{
          paddingVertical: Spacing.LEVEL_3,
          paddingHorizontal: data?.fillBackground ? 0 : Spacing.LEVEL_2,
          gap: data?.fillBackground ? Spacing.LEVEL_4 : Spacing.LEVEL_3
        }}
      >
        <Dialog context="local" />
        <ProgressContent
          title={data?.title}
          paragraph={progress || data?.paragraph}
          centered={data?.fillBackground}
        />

        {!data?.canHideProgress ? null : (
          <Button
            title={cancelCallback.current ? strings.cancel() : strings.hide()}
            type={data?.fillBackground ? "secondary" : "accent"}
            buttonType={
              data?.fillBackground ? { text: colors.primary.accent } : undefined
            }
            fontSize={data?.fillBackground ? AppFontSize.sm : AppFontSize.md}
            fontFamily={data?.fillBackground ? "MEDIUM" : "SEMI_BOLD"}
            onPress={() => {
              if (cancelCallback.current) {
                cancelCallback.current?.();
              }
              setVisible(false);
              setProgress(undefined);
              setData(undefined);
            }}
            width="100%"
            style={{
              borderRadius: Radius.S,
              ...(data?.fillBackground
                ? { paddingVertical: Spacing.LEVEL_3 }
                : {})
            }}
          />
        )}
      </DialogContainer>
    </BaseDialog>
  );
}

export const ProgressContent = ({
  title,
  paragraph,
  centered
}: {
  title?: string;
  paragraph?: string;
  centered?: boolean;
}) => {
  const { colors } = useThemeColors();
  const textAlign = centered ? "center" : "left";

  return (
    <View
      style={{
        gap: centered ? Spacing.LEVEL_4 : Spacing.LEVEL_1
      }}
    >
      <View
        style={{
          gap: Spacing.LEVEL_0_6
        }}
      >
        <Heading fontSize="LG" style={{ textAlign }}>
          {title}
        </Heading>
        <Paragraph fontSize="SM" lineHeight="120%" style={{ textAlign }}>
          {paragraph}
        </Paragraph>
      </View>

      <View
        style={{
          width: centered ? 120 : "100%",
          alignSelf: "center"
        }}
      >
        <ProgressBarComponent
          height={centered ? 4 : 8}
          width={null}
          borderRadius={Radius.XXL}
          animated={true}
          useNativeDriver
          indeterminate
          indeterminateAnimationDuration={2000}
          unfilledColor={
            centered ? colors.secondary.background : colors.tertiary.background
          }
          color={colors.primary.accent}
          borderWidth={0}
        />
      </View>
    </View>
  );
};
