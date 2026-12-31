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

import { Debug, IssueReportResponse } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import Clipboard from "@react-native-clipboard/clipboard";
import React, { useRef, useState } from "react";
import { Linking, Platform, View } from "react-native";
import Config from "react-native-config";
import {
  getBrand,
  getModel,
  getSystemVersion,
  getVersion
} from "react-native-device-info";
import { db } from "../../../common/database";
import { Radius, Spacing } from "../../../common/design/spacing";
import { useStoredRef } from "../../../hooks/use-stored-ref";
import { eSendEvent, ToastManager } from "../../../services/event-manager";
import PremiumService from "../../../services/premium";
import { useUserStore } from "../../../stores/use-user-store";
import { eCloseSheet } from "../../../utils/events";
import { openLinkInBrowser } from "../../../utils/functions";
import { Button } from "../../ui/button";
import {
  createFormRef,
  FormInput,
  validators
} from "../../ui/input/form-input";
import Paragraph from "../../ui/typography/paragraph";
import { SheetHeader } from "../sheet-header";
import { StatusHeader } from "../sheet-header/status-header";

export const Issue = ({
  defaultTitle,
  defaultBody,
  issueTitle
}: {
  defaultTitle?: string;
  defaultBody?: string;
  issueTitle?: string;
}) => {
  const { colors } = useThemeColors();
  const body = useStoredRef("issueBody", "");
  const title = useStoredRef("issueTitle", defaultTitle);
  const [done, setDone] = useState(false);
  const user = useUserStore((state) => state.user);
  const [loading, setLoading] = useState(false);
  const formRef = useRef(
    createFormRef({
      title: title.current || "",
      body: body.current || "",
      email: ""
    })
  );
  const issueReportResponse = useRef<IssueReportResponse>(undefined);

  const onPress = async () => {
    if (loading) return;
    if (!formRef.current.validate()) return;

    const titleValue = formRef.current.getValue("title").trim();
    const bodyValue = formRef.current.getValue("body").trim();

    try {
      setLoading(true);
      issueReportResponse.current = await Debug.report({
        title: titleValue,
        body:
          bodyValue +
          `\n${defaultBody || ""}` +
          `\n_______________
**Device information:**
App version: ${getVersion()}
Platform: ${Platform.OS}
Device: ${getBrand() || ""}-${getModel() || ""}-${getSystemVersion() || ""}
Pro: ${PremiumService.get()}
Logged in: ${user ? "yes" : "no"}
Github Release: ${Config.GITHUB_RELEASE === "true" ? "Yes" : "No"}`,
        accessToken: user ? await db.tokenManager.getAccessToken() : undefined,
        email: user ? undefined : formRef.current.getValue("email").trim()
      });
      if (!issueReportResponse.current) {
        setLoading(false);
        ToastManager.show({
          heading: strings.failedToReportIssueOnGithub(),
          type: "error",
          context: "local"
        });
        return;
      }
      if ("error" in issueReportResponse.current) {
        const { error } = issueReportResponse.current;
        issueReportResponse.current = undefined;
        setLoading(false);
        ToastManager.show({
          heading: error,
          type: "error",
          context: "local"
        });
        return;
      }
      setLoading(false);
      body.reset();
      title.reset();
      formRef.current.setValue("title", "");
      formRef.current.setValue("body", "");
      setDone(true);
    } catch (e) {
      setLoading(false);
      ToastManager.show({
        heading: (e as Error).message,
        type: "error",
        context: "local"
      });
    }
  };

  function getResponseInfo(response?: IssueReportResponse) {
    if (!response || "error" in response) return;
    switch (response.type) {
      case "discussion": {
        const url = response.url;
        return {
          title: strings.thankYouForFeedback(),
          positiveButtonText: strings.copyLink(),
          message: strings.featureRequestMessage(url),
          url: url
        };
      }
      case "issue": {
        const url = response.url;
        return {
          title: strings.thankYouForReporting(),
          positiveButtonText: strings.copyLink(),
          message: strings.bugReportMessage(url),
          url: url
        };
      }
      default: {
        return {
          title: strings.yourSupportRequestHasBeenForwarded(),
          message: strings
            .supportEmailMessage()
            .replace(
              "support@notesnook.com",
              "[support@notesnook.com](mailto:support@notesnook.com)"
            )
        };
      }
    }
  }

  const responseInfo = getResponseInfo(issueReportResponse.current);

  return (
    <View
      style={{
        width: "100%",
        paddingHorizontal: Spacing.LEVEL_2
      }}
    >
      {done ? (
        <View style={{ gap: Spacing.LEVEL_4 }}>
          <StatusHeader
            success
            title={responseInfo?.title}
            description={
              responseInfo ? (
                <RichText text={responseInfo.message} />
              ) : undefined
            }
          />

          <Button
            title={responseInfo?.positiveButtonText || strings.done()}
            onPress={() => {
              if (responseInfo?.url) {
                Clipboard.setString(responseInfo.url);
                ToastManager.show({
                  heading: strings.linkCopied(),
                  type: "success"
                });
              }
              eSendEvent(eCloseSheet);
            }}
            style={{ borderRadius: Radius.S }}
            type="accent"
            width="100%"
          />
        </View>
      ) : (
        <>
          <SheetHeader
            title={issueTitle || strings.issueTitle()}
            description={
              issueTitle ? strings.issueDesc() : strings.issueDesc2()
            }
            icon="warning-circle"
            iconColor={colors.error.accent}
            iconBackground={colors.error.background}
          />

          <View
            style={{
              gap: Spacing.LEVEL_4
            }}
          >
            <View
              style={{
                gap: Spacing.LEVEL_2
              }}
            >
              <FormInput
                name="title"
                formRef={formRef}
                label={strings.issueSummary()}
                placeholder={strings.issueTitlePlaceholder()}
                defaultValue={title.current}
                validators={[validators.required(strings.allFieldsRequired())]}
                onChangeText={(v) => (title.current = v)}
              />

              {!user ? (
                <FormInput
                  name="email"
                  formRef={formRef}
                  label={strings.email()}
                  placeholder={strings.enterEmailAddress()}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  validators={[
                    validators.required(strings.emailRequired()),
                    validators.email(strings.enterValidEmail())
                  ]}
                />
              ) : null}

              <FormInput
                name="body"
                formRef={formRef}
                label={strings.details()}
                placeholder={strings.issuePlaceholder()}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
                validators={[validators.required(strings.allFieldsRequired())]}
                onChangeText={(v) => (body.current = v)}
                containerStyle={{
                  alignItems: "flex-start"
                }}
                inputStyle={{
                  minHeight: 74
                }}
              />
            </View>

            <View
              style={{
                backgroundColor: colors.secondary.background,
                borderRadius: Radius.S,
                padding: Spacing.LEVEL_2,
                gap: Spacing.LEVEL_0
              }}
            >
              {[
                { label: strings.appVersion(), value: getVersion() },
                {
                  label: strings.platform(),
                  value: `${Platform.OS === "ios" ? "iOS" : "Android"} ${getSystemVersion()}`
                },
                {
                  label: strings.model(),
                  value: `${getBrand()} ${getModel()}`
                }
              ].map((item) => (
                <View
                  key={item.label}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    gap: Spacing.LEVEL_2
                  }}
                >
                  <Paragraph fontSize="XS" color={colors.secondary.paragraph}>
                    {item.label}
                  </Paragraph>
                  <Paragraph
                    fontSize="XS"
                    fontFamily="MEDIUM"
                    color={colors.primary.heading}
                    style={{ flexShrink: 1 }}
                  >
                    {item.value}
                  </Paragraph>
                </View>
              ))}
            </View>

            <View style={{ gap: Spacing.LEVEL_2 }}>
              <Button
                onPress={onPress}
                title={loading ? null : strings.submit()}
                loading={loading}
                width="100%"
                type="accent"
                style={{
                  borderRadius: Radius.S
                }}
              />

              <Paragraph
                color={colors.secondary.paragraph}
                fontSize="XS"
                lineHeight="130%"
                style={{
                  textAlign: "center"
                }}
              >
                {strings.issueNotice[0]()}{" "}
                <Paragraph
                  onPress={() => {
                    Linking.openURL(
                      "https://github.com/streetwriters/notesnook/issues"
                    );
                  }}
                  fontSize="XS"
                  fontFamily="MEDIUM"
                  style={{
                    color: colors.primary.accent
                  }}
                >
                  Github.
                </Paragraph>{" "}
                {strings.issueNotice[1]()}{" "}
                <Paragraph
                  style={{
                    color: colors.primary.accent
                  }}
                  fontSize="XS"
                  fontFamily="MEDIUM"
                  onPress={async () => {
                    try {
                      await openLinkInBrowser("https://discord.gg/zQBK97EE22");
                    } catch (e) {
                      console.error(e);
                    }
                  }}
                >
                  {strings.issueNotice[2]()}
                </Paragraph>
              </Paragraph>
            </View>
          </View>
        </>
      )}
    </View>
  );
};

const RICH_TEXT_PATTERN = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g;

const RichText = ({ text }: { text: string }) => {
  const { colors } = useThemeColors();

  return (
    <>
      {text.split(RICH_TEXT_PATTERN).map((part, index) => {
        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
        if (link) {
          return (
            <Paragraph
              key={index}
              fontSize="SM"
              color={colors.primary.accent}
              onPress={() => {
                Linking.openURL(link[2]).catch(() => {
                  /* empty */
                });
              }}
            >
              {link[1]}
            </Paragraph>
          );
        }
        if (part.startsWith("**")) {
          return (
            <Paragraph key={index} fontSize="SM" fontFamily="SEMI_BOLD">
              {part.slice(2, -2)}
            </Paragraph>
          );
        }
        return part;
      })}
    </>
  );
};
