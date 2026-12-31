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
import { getFormattedDate, usePromise } from "@notesnook/common";
import { InboxApiKey } from "@notesnook/core";
import { SerializedKeyPair } from "@notesnook/crypto";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import Clipboard from "@react-native-clipboard/clipboard";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { DatabaseLogger, db } from "../../common/database";
import { Storage } from "../../common/database/storage";
import { Radius, Spacing } from "../../common/design/spacing";
import { presentDialog } from "../../components/dialog/functions";
import AddApiKeySheet, {
  ApiKeyForm
} from "../../components/sheets/add-api-key";
import AppIcon from "../../components/ui/AppIcon";
import { Button } from "../../components/ui/button";
import CirclesBackground from "../../components/ui/circles-background";
import { IconButton } from "../../components/ui/icon-button";
import { ErrorState } from "../../components/ui/state-view";
import LineSeparator from "../../components/ui/seperator/line-separator";
import FormInput, {
  createFormRef,
  FormInputProps,
  InputError,
  validators
} from "../../components/ui/input/form-input";
import { Notice } from "../../components/ui/notice";
import { Pressable } from "../../components/ui/pressable";
import { Radio } from "../../components/ui/radio";
import Heading from "../../components/ui/typography/heading";
import Paragraph from "../../components/ui/typography/paragraph";
import { ToastManager } from "../../services/event-manager";
import Navigation from "../../services/navigation";
import { useSettingStore } from "../../stores/use-setting-store";

type InboxKeysOption = "auto" | "own";
type SetupStep = "choose" | "edit" | "create-key" | "success";

type KeyFieldProps = {
  name: "publicKey" | "privateKey";
  label: string;
  formRef: FormInputProps["formRef"];
  validators: FormInputProps["validators"];
  placeholder?: string;
  labelSize?: "XS" | "SM";
  onPaste: () => void;
};

function KeyField({
  label,
  onPaste,
  labelSize = "XS",
  ...props
}: KeyFieldProps) {
  const { colors } = useThemeColors();
  return (
    <View style={{ gap: Spacing.LEVEL_1 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between"
        }}
      >
        <Paragraph
          fontSize={labelSize}
          color={
            labelSize === "SM"
              ? colors.primary.paragraph
              : colors.secondary.paragraph
          }
        >
          {label}
        </Paragraph>
        <Paragraph
          fontSize="XS"
          color={colors.primary.accent}
          fontFamily="SEMI_BOLD"
          onPress={onPaste}
        >
          {strings.paste()}
        </Paragraph>
      </View>
      <FormInput
        {...props}
        multiline
        containerStyle={{ alignItems: "flex-start" }}
        inputStyle={{
          maxHeight: 180,
          lineHeight: 18,
          textAlignVertical: "top"
        }}
      />
    </View>
  );
}

function StatusIllustration({
  icon,
  title,
  description
}: {
  icon: string;
  title: string;
  description: string;
}) {
  const { colors } = useThemeColors();
  return (
    <View style={{ alignItems: "center", gap: Spacing.LEVEL_7 }}>
      <CirclesBackground size={100}>
        <AppIcon
          name={icon}
          iconFamily="notesnook"
          size={20}
          color={colors.static.white}
        />
      </CirclesBackground>
      <View style={{ alignItems: "center", gap: Spacing.LEVEL_0_6 }}>
        <Heading fontSize="XL" style={{ textAlign: "center" }}>
          {title}
        </Heading>
        <Paragraph
          fontSize="SM"
          lineHeight="120%"
          style={{ textAlign: "center", maxWidth: 274 }}
        >
          {description}
        </Paragraph>
      </View>
    </View>
  );
}

export const SetupInboxKeys = () => {
  const [mode, setMode] = useState<SetupStep>("choose");
  const [option, setOption] = useState<InboxKeysOption>("auto");
  const [error, setError] = useState("");
  const { colors } = useThemeColors();
  const [isLoading, setIsLoading] = useState(false);
  const formRef = useRef(
    createFormRef({
      publicKey: "",
      privateKey: ""
    })
  );
  const [createdKey, setCreatedKey] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleAutoGenerate = async () => {
    try {
      setIsLoading(true);
      await db.user.getInboxKeys();
      ToastManager.show({
        message: strings.inboxKeysSaved(),
        type: "success"
      });
      useSettingStore.setState({
        inboxEnabled: true
      });
      setMode("create-key");
    } catch (error) {
      DatabaseLogger.error(error as Error);
      ToastManager.error(error as Error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleContinue = () => {
    if (option === "auto") {
      handleAutoGenerate();
    } else {
      setMode("edit");
    }
  };

  const handleSave = async () => {
    try {
      if (!formRef.current.validate()) return;
      const keysEdited: SerializedKeyPair = {
        publicKey: formRef.current.getValue("publicKey"),
        privateKey: formRef.current.getValue("privateKey")
      };

      const result = await Storage.validatePGPKeyPair(keysEdited);

      if (!result.isValid) {
        setError(result.message);
        return;
      }
      await db.user?.saveInboxKeys(keysEdited);
      useSettingStore.setState({
        inboxEnabled: true
      });
      ToastManager.show({
        message: strings.inboxKeysSaved(),
        type: "success"
      });
      setMode("create-key");
    } catch (e) {
      DatabaseLogger.error(e);
      ToastManager.error(e as Error);
    }
  };

  const pasteInto = async (name: "publicKey" | "privateKey") => {
    const value = await Clipboard.getString();
    if (!value) return;
    formRef.current.setValue(name, value.trim());
  };

  const handleCopyKey = () => {
    if (!createdKey) return;
    Clipboard.setString(createdKey);
    setCopied(true);
    ToastManager.show({
      message: strings.apiKeyCopiedToClipboard(),
      type: "success"
    });
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingHorizontal: Spacing.LEVEL_3,
        paddingVertical: Spacing.LEVEL_4,
        gap: Spacing.LEVEL_4
      }}
    >
      {mode === "choose" ? (
        <>
          <StatusIllustration
            icon="shield-check"
            title={strings.setupInboxKeys()}
            description={strings.setupInboxKeysDesc()}
          />

          <View style={{ gap: Spacing.LEVEL_2 }}>
            <InboxKeysOptionCard
              title={strings.autoGenerateKeys()}
              description={strings.autoGenerateKeysDesc()}
              selected={option === "auto"}
              onPress={() => setOption("auto")}
            />
            <InboxKeysOptionCard
              title={strings.provideOwnKeys()}
              description={strings.provideOwnKeysDesc()}
              selected={option === "own"}
              onPress={() => setOption("own")}
            />
          </View>

          <Button
            title={strings.continue()}
            type="accent"
            width="100%"
            onPress={handleContinue}
            loading={isLoading}
            disabled={isLoading}
          />
        </>
      ) : null}

      {mode === "edit" ? (
        <>
          <KeyField
            name="publicKey"
            label={strings.publicKey()}
            formRef={formRef}
            validators={[validators.required(strings.publicKeyRequired())]}
            placeholder={strings.enterPgpPublicKey()}
            onPaste={() => pasteInto("publicKey")}
          />
          <KeyField
            name="privateKey"
            label={strings.privateKey()}
            formRef={formRef}
            validators={[validators.required(strings.privateKeyRequired())]}
            placeholder={strings.enterPgpPrivateKey()}
            onPaste={() => pasteInto("privateKey")}
          />

          {error ? (
            <View style={{ marginTop: -Spacing.LEVEL_1 }}>
              <InputError error={error} />
            </View>
          ) : null}

          <Button
            title={strings.save()}
            type="accent"
            width="100%"
            onPress={handleSave}
          />
        </>
      ) : null}

      {mode === "create-key" ? (
        <ApiKeyForm
          onCreated={(key) => {
            setCreatedKey(key || "");
            setMode("success");
          }}
        />
      ) : null}

      {mode === "success" ? (
        <>
          <StatusIllustration
            icon="shield-check"
            title={strings.apiKeyCreatedSuccessfully()}
            description={strings.apiKeyCreatedDesc()}
          />

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: Spacing.LEVEL_1,
              padding: Spacing.LEVEL_2,
              backgroundColor: colors.secondary.background,
              borderRadius: Radius.S
            }}
          >
            <Paragraph numberOfLines={1} style={{ flex: 1 }} fontSize="SM">
              {createdKey}
            </Paragraph>
            <IconButton
              name={copied ? "check" : "copy-simple"}
              iconFamily="notesnook"
              size={16}
              color={copied ? colors.primary.accent : colors.primary.icon}
              onPress={handleCopyKey}
            />
          </View>

          <Button
            title={strings.done()}
            type="accent"
            width="100%"
            onPress={() => Navigation.goBack()}
          />
        </>
      ) : null}
    </ScrollView>
  );
};

type InboxKeysOptionCardProps = {
  title: string;
  description: string;
  selected: boolean;
  onPress: () => void;
};

function InboxKeysOptionCard({
  title,
  description,
  selected,
  onPress
}: InboxKeysOptionCardProps) {
  const { colors } = useThemeColors();
  return (
    <Pressable
      type="transparent"
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: Spacing.LEVEL_1,
        padding: Spacing.LEVEL_2,
        borderRadius: Radius.XS,
        borderWidth: 1,
        borderColor: selected ? colors.primary.accent : colors.primary.border,
        backgroundColor: selected ? colors.selected.background : "transparent"
      }}
    >
      <Radio selected={selected} />
      <View style={{ flex: 1, gap: Spacing.LEVEL_1 }}>
        <Heading fontSize="SM" lineHeight="100%">
          {title}
        </Heading>
        <Paragraph fontSize="XS">{description}</Paragraph>
      </View>
    </Pressable>
  );
}

const ManageInboxKeys = () => {
  const keys = usePromise(() => db.user.getInboxKeys());
  const inboxKeys = keys.status === "fulfilled" ? keys.value : undefined;
  const formRef = useRef(
    createFormRef({
      publicKey: "",
      privateKey: ""
    })
  );
  const [formVersion, setFormVersion] = useState(0);
  const [hasChanged, setHasChanged] = useState(false);
  const [error, setError] = useState("");

  const pasteInto = async (name: "publicKey" | "privateKey") => {
    const value = await Clipboard.getString();
    if (!value) return;
    formRef.current.setValue(name, value.trim());
    setFormVersion((prev) => prev + 1);
  };

  useEffect(() => {
    if (!inboxKeys) return;

    formRef.current.setValue("publicKey", inboxKeys.publicKey || "");
    formRef.current.setValue("privateKey", inboxKeys.privateKey || "");
    setFormVersion((prev) => prev + 1);
  }, [inboxKeys]);

  useEffect(() => {
    const unsub = formRef.current?.subscribeChange(() => {
      const values = formRef.current?.getValues();
      if (
        inboxKeys?.publicKey !== values.publicKey ||
        inboxKeys.privateKey !== values.privateKey
      ) {
        setHasChanged(true);
      } else {
        setHasChanged(false);
      }
      setError("");
    });
    return unsub;
  }, [inboxKeys?.privateKey, inboxKeys?.publicKey]);

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingHorizontal: Spacing.LEVEL_3,
        paddingVertical: Spacing.LEVEL_4,
        gap: Spacing.LEVEL_3
      }}
    >
      <Notice type="alert" text={strings.changingInboxPgpKeysNotice()} />

      <View style={{ gap: Spacing.LEVEL_2 }}>
        <KeyField
          key={`public-key-${formVersion}`}
          name="publicKey"
          label={strings.publicKey()}
          formRef={formRef}
          validators={[validators.required(strings.publicKeyRequired())]}
          onPaste={() => pasteInto("publicKey")}
          labelSize="SM"
        />
        <KeyField
          key={`private-key-${formVersion}`}
          name="privateKey"
          label={strings.privateKey()}
          formRef={formRef}
          validators={[validators.required(strings.privateKeyRequired())]}
          onPaste={() => pasteInto("privateKey")}
          labelSize="SM"
        />
      </View>

      {error ? (
        <View style={{ marginTop: -Spacing.LEVEL_1 }}>
          <InputError error={error} />
        </View>
      ) : null}

      <Button
        title={strings.save()}
        disabled={!hasChanged}
        type="accent"
        width={"100%"}
        onPress={async () => {
          try {
            const keysEdited: SerializedKeyPair = {
              publicKey: formRef.current.getValue("publicKey"),
              privateKey: formRef.current.getValue("privateKey")
            };

            if (!keysEdited.privateKey || !keysEdited.publicKey) {
              if (!formRef.current.validate()) return;
            }

            const result = await Storage.validatePGPKeyPair(keysEdited);

            if (!result.isValid) {
              setError(result.message);
              return;
            }

            presentDialog({
              title: strings.areYouSure(),
              paragraph: strings.changingInboxPgpKeysNotice(),
              positiveText: strings.yes(),
              negativeText: strings.no(),
              positivePress: async () => {
                try {
                  await db.user?.saveInboxKeys(keysEdited);
                  ToastManager.show({
                    message: strings.inboxKeysSaved(),
                    type: "success"
                  });
                  Navigation.goBack();
                  return true;
                } catch (e) {
                  ToastManager.error(e as Error);
                  DatabaseLogger.error(e);
                  return false;
                }
              }
            });
          } catch (e) {
            DatabaseLogger.error(e);
            ToastManager.error(e as Error);
          }
        }}
      />
    </ScrollView>
  );
};

const InboxKeysList = () => {
  const inboxEnabled = useSettingStore((state) => state.inboxEnabled);
  const apiKeysPromise = usePromise(
    () => db.inboxApiKeys.get(),
    [inboxEnabled]
  );
  const { colors } = useThemeColors();

  if (apiKeysPromise.status === "pending") {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          paddingHorizontal: Spacing.LEVEL_3,
          gap: Spacing.LEVEL_2,
          width: "100%"
        }}
      >
        <ActivityIndicator size={24} color={colors.primary.icon} />
        <Paragraph color={colors.secondary.paragraph}>
          {strings.loadingApiKeys()}
        </Paragraph>
      </View>
    );
  }

  if (apiKeysPromise.status === "rejected") {
    DatabaseLogger.log(apiKeysPromise.reason);
    return (
      <ErrorState
        title={strings.somethingWentWrong()}
        description={strings.failedToLoadApiKeys()}
        onRetry={() => apiKeysPromise.refresh()}
      />
    );
  }

  const apiKeys = apiKeysPromise.value || [];

  return (
    <ScrollView
      contentContainerStyle={{
        width: "100%",
        paddingHorizontal: Spacing.LEVEL_3,
        minHeight: "100%",
        paddingVertical: Spacing.LEVEL_4
      }}
    >
      {apiKeys.length === 0 ? (
        <View style={{ alignItems: "center", gap: Spacing.LEVEL_4 }}>
          <StatusIllustration
            icon="key-plus"
            title={strings.createKey()}
            description={strings.createFirstApiKey()}
          />

          <Button
            title={strings.continue()}
            type="transparent"
            icon="plus"
            iconFamily="notesnook"
            iconSize={16}
            onPress={() => {
              AddApiKeySheet.present(() => apiKeysPromise.refresh());
            }}
          />
        </View>
      ) : (
        <View style={{ gap: Spacing.LEVEL_3 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center"
            }}
          >
            <Heading fontSize="LG">{strings.viewAPIKeys()}</Heading>

            <IconButton
              name="plus"
              iconFamily="notesnook"
              size={20}
              padding={10}
              color={colors.primary.accent}
              onPress={() => {
                if (apiKeys.length >= 10) {
                  presentDialog({
                    title: strings.apiKeysLimitReached(),
                    paragraph: strings.apiKeysLimitReachedMessage(),
                    negativeText: strings.ok()
                  });
                } else {
                  AddApiKeySheet.present(() => apiKeysPromise.refresh());
                }
              }}
            />
          </View>

          {apiKeys.map((key, i) => (
            <React.Fragment key={key.key}>
              <ApiKeyItem
                apiKey={key}
                onRevoke={() => apiKeysPromise.refresh()}
              />
              {apiKeys[i + 1] ? <LineSeparator /> : null}
            </React.Fragment>
          ))}
        </View>
      )}
    </ScrollView>
  );
};

const VIEW_KEY_TIMEOUT = 15;

type ApiKeyItemProps = {
  apiKey: InboxApiKey;
  onRevoke: () => void;
};

function ApiKeyItem({ apiKey, onRevoke }: ApiKeyItemProps) {
  const { colors } = useThemeColors();
  const [copied, setCopied] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(VIEW_KEY_TIMEOUT);

  async function viewKey() {
    presentDialog({
      title: strings.authenticateToViewApiKey(),
      paragraph: strings.enterPasswordToViewApiKey(),
      positiveText: strings.authenticate(),
      negativeText: strings.cancel(),
      secureTextEntry: true,
      form: {
        formRef: createFormRef({
          password: ""
        }),
        items: [
          {
            name: "password",
            placeholder: strings.accountPassword(),
            ref: React.createRef(),
            validators: [validators.required(strings.passwordRequired())]
          }
        ],
        onFormSubmit: async (form) => {
          try {
            if (!form.validate()) return false;
            const verified = await db.user.verifyPassword(
              form.getValue("password")
            );
            if (!verified) {
              form.setError("password", strings.invalidPassword());
              return false;
            }
            setViewing(true);
            return true;
          } catch (error) {
            form.setError("password", (error as Error).message);
            return false;
          }
        }
      }
    });
  }

  async function copyToClipboard() {
    if (!viewing) return;
    try {
      Clipboard.setString(apiKey.key);
      setCopied(true);
      ToastManager.show({
        message: strings.apiKeyCopiedToClipboard(),
        type: "success"
      });
    } catch (error) {
      ToastManager.show({
        message: strings.failedToCopyToClipboard(),
        type: "error"
      });
    }
  }

  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => {
        setCopied(false);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [copied]);

  useEffect(() => {
    if (viewing) {
      setSecondsLeft(VIEW_KEY_TIMEOUT);
      const interval = setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            setViewing(false);
            return VIEW_KEY_TIMEOUT;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [viewing]);

  const isApiKeyExpired =
    apiKey.expiryDate !== -1 && Date.now() > apiKey.expiryDate;

  const revokeKey = () => {
    presentDialog({
      title: strings.revokeInboxApiKey(apiKey.name),
      paragraph: strings.revokeApiKeyConfirmation(apiKey.name),
      positiveText: strings.revoke(),
      negativeText: strings.cancel(),
      positiveType: "destructive",
      positivePress: async () => {
        try {
          setIsRevoking(true);
          await db.inboxApiKeys.revoke(apiKey.key);
          onRevoke();
          ToastManager.show({
            message: strings.apiKeyRevoked(),
            type: "success"
          });
          return true;
        } catch (error) {
          ToastManager.show({
            message: strings.failedToRevokeApiKey(),
            type: "error"
          });
          return false;
        } finally {
          setIsRevoking(false);
        }
      }
    });
  };

  return (
    <View
      style={{
        backgroundColor: colors.secondary.background,
        borderRadius: Radius.S,
        padding: Spacing.LEVEL_2,
        gap: Spacing.LEVEL_2
      }}
    >
      <View style={{ gap: Spacing.LEVEL_0_6 }}>
        <Heading fontSize="MD">{apiKey.name}</Heading>

        <View style={{ gap: Spacing.LEVEL_0 }}>
          <Paragraph fontSize="XS" color={colors.secondary.paragraph}>
            {strings.status()}:{" "}
            <Paragraph
              fontSize="XS"
              fontFamily="SEMI_BOLD"
              color={
                isApiKeyExpired ? colors.error.accent : colors.primary.accent
              }
            >
              {apiKey.lastUsedAt
                ? `${strings.lastUsedOn()} ${getFormattedDate(apiKey.lastUsedAt, "date")}`
                : strings.neverUsed()}
            </Paragraph>
          </Paragraph>
          <Paragraph fontSize="XS" color={colors.secondary.paragraph}>
            {strings.created()}: {getFormattedDate(apiKey.dateCreated, "date")}
          </Paragraph>
          <Paragraph fontSize="XS" color={colors.secondary.paragraph}>
            {isApiKeyExpired ? strings.expired() : strings.expires()}:{" "}
            <Paragraph
              fontSize="XS"
              color={
                isApiKeyExpired
                  ? colors.error.accent
                  : colors.secondary.paragraph
              }
            >
              {apiKey.expiryDate === -1
                ? strings.never()
                : getFormattedDate(apiKey.expiryDate, "date")}
            </Paragraph>
          </Paragraph>
        </View>
      </View>

      <LineSeparator />

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: Spacing.LEVEL_1
        }}
      >
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: Spacing.LEVEL_1,
            padding: Spacing.LEVEL_2,
            backgroundColor: colors.tertiary.background,
            borderRadius: Radius.S
          }}
        >
          <Paragraph
            numberOfLines={1}
            ellipsizeMode={viewing ? "tail" : "clip"}
            style={{ flex: 1 }}
            fontSize="SM"
          >
            {viewing ? apiKey.key : "\u2022".repeat(20)}
          </Paragraph>

          {viewing ? null : (
            <IconButton
              name="eye-filled"
              iconFamily="notesnook"
              size={16}
              color={colors.primary.icon}
              onPress={viewKey}
            />
          )}
        </View>

        {viewing ? (
          <>
            <Paragraph
              fontSize="XS"
              fontFamily="MEDIUM"
              color={colors.primary.accent}
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {secondsLeft}s
            </Paragraph>
            <IconButton
              name={copied ? "check" : "copy-simple"}
              iconFamily="notesnook"
              size={16}
              padding={Spacing.LEVEL_0}
              color={copied ? colors.primary.accent : colors.primary.icon}
              onPress={copyToClipboard}
            />
          </>
        ) : null}

        <IconButton
          type="tertiary"
          name="trash"
          iconFamily="notesnook"
          size={16}
          padding={Spacing.LEVEL_1}
          color={colors.error.icon}
          disabled={isRevoking}
          onPress={revokeKey}
          style={{ borderRadius: Radius.XS }}
        />
      </View>
    </View>
  );
}

export { InboxKeysList, ManageInboxKeys };
