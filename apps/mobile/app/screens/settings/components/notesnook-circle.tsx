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
import { CirclePartner, SubscriptionStatus } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import Clipboard from "@react-native-clipboard/clipboard";
import React, { useEffect, useState } from "react";
import { useAsync } from "react-async-hook";
import { Image, ScrollView, View } from "react-native";
import { db } from "../../../common/database";
import { Radius, Spacing } from "../../../common/design/spacing";
import { presentDialog } from "../../../components/dialog/functions";
import AppIcon from "../../../components/ui/AppIcon";
import { Button } from "../../../components/ui/button";
import { Notice } from "../../../components/ui/notice";
import Heading from "../../../components/ui/typography/heading";
import { Spinner } from "../../../components/ui/spinner";
import Paragraph from "../../../components/ui/typography/paragraph";
import { eSendEvent, ToastManager } from "../../../services/event-manager";
import Navigation from "../../../services/navigation";
import PremiumService from "../../../services/premium";
import { useUserStore } from "../../../stores/use-user-store";
import { eCloseSimpleDialog } from "../../../utils/events";
import { openLinkInBrowser } from "../../../utils/functions";
import { AppFontSize } from "../../../utils/size";
import { sleep } from "../../../utils/time";
let p: any;
export const NotesnookCircle = () => {
  const { colors } = useThemeColors();
  const user = useUserStore((state) => state.user);
  const isOnTrial =
    PremiumService.get() &&
    user?.subscription?.status === SubscriptionStatus.TRIAL;
  const isFree = !PremiumService.get();
  const partners = useAsync(db.circle.partners, [], {
    initialState: () => p
  });
  p = partners.result;

  useEffect(() => {
    if (isFree || isOnTrial) {
      presentDialog({
        icon: "warning-circle",
        centered: true,
        iconFamily: "notesnook",
        iconType: "error",
        title: strings.subscriptionRequired(),
        paragraph: isFree
          ? strings.freeUserCircleNotice()
          : strings.trialUserCircleNotice(),
        positiveText: isFree ? strings.upgradeNow() : strings.close(),
        positivePress: async () => {
          if (!isFree) {
            Navigation.goBack();
            return;
          }
          eSendEvent(eCloseSimpleDialog);
          await sleep(300);
          Navigation.navigate("PayWall", {
            context: "logged-in"
          });
          return true;
        },
        onClose: () => {
          Navigation.goBack();
        }
      });
    }
  }, []);

  return (
    <View>
      <ScrollView
        contentContainerStyle={{
          gap: Spacing.LEVEL_3,
          paddingHorizontal: Spacing.LEVEL_3,
          paddingTop: Spacing.LEVEL_4,
          paddingBottom: Spacing.LEVEL_8
        }}
      >
        <View
          style={{
            gap: Spacing.LEVEL_0_6
          }}
        >
          <Heading fontSize="XL">{strings.partnerOffers()}</Heading>
          <Paragraph fontSize="SM" lineHeight="120%">
            {strings.partnerOffersDesc()}
          </Paragraph>
        </View>

        {!isFree && !isOnTrial ? null : (
          <View style={{ gap: Spacing.LEVEL_2 }}>
            <Paragraph fontSize="SM" lineHeight="120%">
              {isFree
                ? strings.freeUserCircleNotice()
                : strings.trialUserCircleNotice()}
            </Paragraph>

            {isOnTrial ? null : (
              <Button
                title={strings.upgradePlan()}
                onPress={() => {
                  Navigation.navigate("PayWall", {
                    canGoBack: true,
                    context: useUserStore.getState().user
                      ? "logged-in"
                      : "logged-out"
                  });
                }}
                fontSize={AppFontSize.sm}
                style={{
                  alignSelf: "flex-start",
                  paddingHorizontal: 0,
                  paddingVertical: 0
                }}
              />
            )}
          </View>
        )}

        {partners.loading ? <Spinner color={colors.primary.accent} /> : null}

        {partners.error ? (
          <Notice type="alert" text={partners.error.message} />
        ) : null}

        {partners.result?.map((item) => (
          <Partner
            key={item.id}
            item={item}
            available={!isFree && !isOnTrial}
          />
        ))}
      </ScrollView>
    </View>
  );
};

const Partner = ({
  item,
  available
}: {
  item: CirclePartner;
  available: boolean;
}) => {
  const { colors } = useThemeColors();
  const [code, setCode] = useState<string>();
  const [copied, setCopied] = useState(false);

  return (
    <View
      style={{
        borderRadius: Radius.MD,
        backgroundColor: colors.secondary.background,
        padding: Spacing.LEVEL_3,
        gap: Spacing.LEVEL_1
      }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "flex-start",
          alignItems: "center",
          gap: Spacing.LEVEL_1
        }}
      >
        <Image
          src={item.logoBase64}
          style={{
            width: 24,
            height: 24
          }}
        />
        <Heading fontSize="MD">{item.name}</Heading>
      </View>

      <Paragraph fontSize="SM" lineHeight="130%">
        {item.longDescription.trim()}
      </Paragraph>

      <View
        style={{
          width: "100%",
          borderRadius: Radius.XS,
          backgroundColor: colors.primary.shade,
          padding: Spacing.LEVEL_1,
          flexDirection: "row",
          alignItems: "center",
          gap: Spacing.LEVEL_0
        }}
      >
        <AppIcon
          name="sparkle"
          iconFamily="notesnook"
          size={12}
          color={colors.primary.accent}
        />
        <Paragraph
          fontSize="XS"
          lineHeight="100%"
          color={colors.primary.accent}
          style={{ flexShrink: 1 }}
        >
          {item.offerDescription}
        </Paragraph>
      </View>

      {available ? (
        <>
          {!code ? (
            <Button
              type="tertiary"
              style={{
                marginTop: Spacing.LEVEL_1,
                borderRadius: Radius.XS
              }}
              title={strings.redeemCode()}
              width="100%"
              onPress={() => {
                if (!PremiumService.get()) {
                  Navigation.navigate("PayWall", {
                    canGoBack: true,
                    context: useUserStore.getState().user
                      ? "logged-in"
                      : "logged-out"
                  });
                  return;
                }

                db.circle
                  .redeem(item.id)
                  .then((result) => setCode(result?.code))
                  .catch((e) => ToastManager.error(e));
              }}
            />
          ) : (
            <>
              <View
                style={{
                  marginTop: Spacing.LEVEL_1,
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexDirection: "row",
                  gap: Spacing.LEVEL_2,
                  borderWidth: 1,
                  borderStyle: "dashed",
                  borderColor: colors.primary.accent,
                  borderRadius: Radius.XS,
                  paddingVertical: Spacing.LEVEL_1,
                  paddingHorizontal: Spacing.LEVEL_3
                }}
              >
                <Paragraph
                  fontSize="SM"
                  lineHeight="120%"
                  selectable
                  style={{ flexShrink: 1 }}
                >
                  {code}
                </Paragraph>

                <Button
                  title={copied ? strings.copied() : strings.copy()}
                  type="tertiary"
                  icon={copied ? "check" : "copy-simple"}
                  iconFamily="notesnook"
                  fontSize={AppFontSize.sm}
                  buttonType={{ text: colors.primary.accent }}
                  textStyle={{ marginRight: 0 }}
                  style={{
                    paddingVertical: Spacing.LEVEL_0,
                    paddingHorizontal: Spacing.LEVEL_0,
                    borderRadius: Radius.XXS
                  }}
                  onPress={() => {
                    Clipboard.setString(code);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 3000);
                  }}
                />
              </View>

              {item.codeRedeemUrl ? (
                <Paragraph
                  fontSize="XS"
                  lineHeight="120%"
                  color={colors.primary.accent}
                  onPress={() => {
                    if (item.codeRedeemUrl) {
                      openLinkInBrowser(
                        item.codeRedeemUrl.replace("{{code}}", code)
                      );
                    }
                  }}
                >
                  <Paragraph
                    fontSize="XS"
                    fontFamily="MEDIUM"
                    color={colors.primary.accent}
                    style={{ textDecorationLine: "underline" }}
                  >
                    {strings.claimPromotion[0]()}
                  </Paragraph>{" "}
                  <Paragraph fontSize="XS" color={colors.secondary.paragraph}>
                    {strings.claimPromotion[1]()}
                  </Paragraph>
                </Paragraph>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </View>
  );
};
