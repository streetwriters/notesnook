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

import { sanitizeFilename, useIsFeatureAvailable } from "@notesnook/common";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import Clipboard from "@react-native-clipboard/clipboard";
import React, {
  Dispatch,
  SetStateAction,
  useEffect,
  useRef,
  useState
} from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  TextInput,
  View
} from "react-native";
import RNFetchBlob from "react-native-blob-util";
import * as ScopedStorage from "react-native-scoped-storage";
import isMobilePhone from "validator/lib/isMobilePhone";
import { db } from "../../../common/database";
import { Radius, Spacing } from "../../../common/design/spacing";
import filesystem from "../../../common/filesystem";
import PaywallSheet from "../../../components/sheets/paywall";
import { SheetHeader } from "../../../components/sheets/sheet-header";
import { StatusHeader } from "../../../components/sheets/sheet-header/status-header";
import AppIcon from "../../../components/ui/AppIcon";
import { Button } from "../../../components/ui/button";
import FormInput, {
  createFormRef,
  InputError,
  validators
} from "../../../components/ui/input/form-input";
import PinInput from "../../../components/ui/pin-input";
import { Pressable } from "../../../components/ui/pressable";
import { ProBadge } from "../../../components/ui/pro-badge";
import Heading from "../../../components/ui/typography/heading";
import Paragraph from "../../../components/ui/typography/paragraph";
import useTimer from "../../../hooks/use-timer";
import {
  eSendEvent,
  presentSheet,
  ToastManager
} from "../../../services/event-manager";
import { useUserStore } from "../../../stores/use-user-store";
import { eCloseSheet } from "../../../utils/events";
import { AppFontSize } from "../../../utils/size";
import { sleep } from "../../../utils/time";
const getMfaMethods = (): MFAMethod[] => [
  {
    id: "app",
    title: strings.mfaAuthAppTitle(),
    body: strings.mfaAuthAppDesc(),
    icon: "device-mobile-camera"
  },
  {
    id: "sms",
    title: strings.mfaSmsTitle(),
    body: strings.mfaSmsDesc(),
    icon: "chat"
  },
  {
    id: "email",
    title: strings.mfaEmailTitle(),
    body: strings.mfaEmailDesc(),
    icon: "envelope-simple"
  }
];
type MFAMethod = {
  id: "email" | "sms" | "app";
  title?: string;
  body?: string;
  icon?: string;
  recommended?: boolean | undefined;
};

type MFAStep = {
  id: string;
  props: { [name: string]: unknown };
};

type MFAStepProps = {
  recovery?: boolean;
  onSuccess?: (method?: MFAMethod) => void;
  setStep?: Dispatch<SetStateAction<MFAStep>>;
  method?: MFAMethod;
  isSetup?: boolean;
};
export const MFAMethodsPickerStep = ({ recovery, onSuccess }: MFAStepProps) => {
  const user = useUserStore((state) => state.user);
  const featureAvailable = useIsFeatureAvailable("sms2FA");

  const getMethods = () => {
    if (!recovery) return getMfaMethods();
    return getMfaMethods().filter((m) => m.id !== user?.mfa?.primaryMethod);
  };

  const onMethodPress = (item: MFAMethod) => {
    if (item.id === "sms" && featureAvailable && !featureAvailable?.isAllowed) {
      ToastManager.show({
        message: featureAvailable?.error,
        type: "info",
        context: "local",
        actionText: strings.upgrade(),
        func: () => {
          PaywallSheet.present(featureAvailable);
        }
      });
      return;
    }

    onSuccess && onSuccess(item);
  };

  return (
    <View
      style={{
        paddingHorizontal: Spacing.LEVEL_2
      }}
    >
      <SheetHeader
        title={strings.twoFactorAuth()}
        description={strings.twoFactorAuthDesc()}
      />

      <View style={{ gap: Spacing.LEVEL_0 }}>
        {getMethods().map((item) => (
          <Pressable
            key={item.title}
            onPress={() => onMethodPress(item)}
            style={{
              paddingVertical: Spacing.LEVEL_1,
              flexDirection: "row",
              gap: Spacing.LEVEL_1,
              borderRadius: Radius.S
            }}
          >
            <MethodIcon name={item.icon as string} />
            <View
              style={{
                flex: 1,
                gap: Spacing.LEVEL_1
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: Spacing.LEVEL_1
                }}
              >
                <Heading fontSize="MD" style={{ flexShrink: 1 }}>
                  {item.title}
                </Heading>
                {item.id === "sms" &&
                featureAvailable &&
                !featureAvailable.isAllowed ? (
                  <ProBadge />
                ) : null}
              </View>
              <Paragraph fontSize="SM" lineHeight="120%">
                {item.body}
              </Paragraph>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
};

const MethodIcon = ({ name }: { name: string }) => {
  const { colors } = useThemeColors();
  return (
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
      <AppIcon
        size={16}
        iconFamily="notesnook"
        color={colors.primary.icon}
        name={name}
      />
    </View>
  );
};

const LoadingInfo = ({ text }: { text: string }) => {
  const { colors } = useThemeColors();
  return (
    <View
      style={{
        alignItems: "center",
        gap: Spacing.LEVEL_2,
        paddingTop: Spacing.LEVEL_2,
        paddingBottom: Spacing.LEVEL_8
      }}
    >
      <ActivityIndicator size={24} color={colors.primary.accent} />
      <Paragraph fontSize="SM">
        {text}... {strings.pleaseWait()}
      </Paragraph>
    </View>
  );
};

export const MFASetup = ({
  method,
  onSuccess,
  setStep,
  recovery
}: MFAStepProps) => {
  const { colors } = useThemeColors();
  const user = useUserStore((state) => state.user);
  const methodId = method?.id;
  const formRef = useRef(
    createFormRef({
      target: "",
      code: ""
    })
  );
  const targetInputRef = useRef<TextInput>(null);
  const codeInputRef = useRef<TextInput>(null);
  const [authenticatorDetails, setAuthenticatorDetails] = useState({
    sharedKey: null,
    authenticatorUri: null
  });
  const { seconds, setId, start } = useTimer(method?.id);

  const [loading, setLoading] = useState(method?.id === "app" ? true : false);
  const [enabling, setEnabling] = useState(false);
  const [sending, setSending] = useState(false);
  const [codeValue, setCodeValue] = useState("");
  const [generalError, setGeneralError] = useState<string>();

  useEffect(() => {
    if (methodId === "app") {
      setLoading(true);
      db.mfa
        ?.setup("app")
        .then((data) => {
          setAuthenticatorDetails(data);
          setLoading(false);
        })
        .catch((error: Error) => {
          setLoading(false);
          setGeneralError(error.message);
        });
      return;
    }

    setLoading(false);
  }, [methodId]);

  useEffect(() => {
    if (!methodId) return;

    formRef.current.clearErrors();
    formRef.current.setValue(
      "target",
      methodId === "email"
        ? user?.email || ""
        : methodId === "app"
          ? authenticatorDetails.sharedKey || ""
          : formRef.current.getValue("target")
    );
    formRef.current.setValue("code", "");
    setCodeValue("");
    setGeneralError(undefined);
  }, [authenticatorDetails.sharedKey, methodId, user?.email]);

  const codeHelpText = {
    app: strings.mfaAppCodeHelpText(),
    sms: strings.mfaSmsCodeHelpText(),
    email: strings.mfaEmailCodeHelpText()
  };

  const targetValidators =
    method?.id === "sms"
      ? [
          validators.required(strings.phoneNumberNotEntered()),
          (value: string) =>
            isMobilePhone(value, "any", {
              strictMode: true
            })
              ? undefined
              : strings.enterValidPhone()
        ]
      : method?.id === "email"
        ? [
            validators.required(strings.emailRequired()),
            validators.email(strings.enterValidEmail())
          ]
        : [];

  const codeValidators = [
    validators.required(strings.enterSixDigitCode()),
    (value: string) =>
      /^\d{6}$/.test(value.trim()) ? undefined : strings.enterSixDigitCode()
  ];

  const onNext = async () => {
    const code = codeValue.trim();
    const codeValidationError = codeValidators
      .map((validator) => validator(code))
      .find(Boolean);

    if (codeValidationError) {
      setGeneralError(codeValidationError);
      return;
    }

    try {
      if (!method) return;

      setGeneralError(undefined);
      setEnabling(true);
      if (recovery) {
        await db.mfa.enableFallback(method.id, code);
      } else {
        await db.mfa.enable(method.id, code);
      }

      const user = await db.user.fetchUser();
      useUserStore.getState().setUser(user);
      onSuccess && onSuccess(method);
      setEnabling(false);
    } catch (e) {
      const error = e as Error;
      setGeneralError(error.message);
      setEnabling(false);
    }
  };

  const onSendCode = async () => {
    if (!method || sending) return;

    if (method.id !== "app" && formRef.current.validateField("target")) {
      return;
    }

    if (method.id === "app" && authenticatorDetails.sharedKey) {
      Clipboard.setString(authenticatorDetails.sharedKey);
      if (authenticatorDetails.authenticatorUri) {
        await Linking.openURL(authenticatorDetails.authenticatorUri).catch(
          console.log
        );
      }

      ToastManager.show({
        heading: strings.codesCopied(),
        type: "success",
        context: "local"
      });
      return;
    }

    try {
      const target = formRef.current.getValue("target").trim();

      setGeneralError(undefined);
      if (seconds) {
        setGeneralError(strings.resendCodeWait());
        return;
      }

      setSending(true);
      await db.mfa.setup(method.id, method.id === "sms" ? target : undefined);

      if (method.id === "sms") {
        setId(method.id + target);
      }
      await sleep(300);
      start(60, method.id === "sms" ? method.id + target : method.id);
      setSending(false);
      ToastManager.show({
        heading: strings["2faCodeSentVia"](method.id),
        type: "success",
        context: "local"
      });
      codeInputRef.current?.focus();
    } catch (e) {
      setSending(false);
      const error = e as Error;
      if (method.id === "sms" || method.id === "email") {
        formRef.current.setError("target", error.message);
      } else {
        setGeneralError(error.message);
      }
    }
  };

  const onChangeMethodPress = () => {
    setStep &&
      setStep({
        id: "mfapick",
        props: {
          recovery: recovery
        }
      });
  };

  return !method ? null : (
    <View
      style={{
        paddingHorizontal: Spacing.LEVEL_2,
        gap: Spacing.LEVEL_1
      }}
    >
      <SheetHeader title={method?.title} description={method?.body} />

      <View>
        {loading ? (
          <LoadingInfo text={strings.gettingInformation()} />
        ) : (
          <>
            <FormInput
              key={`${method.id}-${authenticatorDetails.sharedKey || user?.email || ""}`}
              name="target"
              label={
                method.id === "email"
                  ? strings.email()
                  : method.id === "sms"
                    ? strings.phoneNumber()
                    : strings.secretKey()
              }
              formRef={formRef}
              fwdRef={targetInputRef}
              loading={method?.id !== "sms"}
              editable={method.id === "sms"}
              defaultValue={
                method.id === "email"
                  ? user?.email || ""
                  : method.id === "app"
                    ? authenticatorDetails.sharedKey || ""
                    : undefined
              }
              multiline={method.id === "app"}
              inputStyle={
                method.id === "app"
                  ? { color: colors.secondary.paragraph }
                  : undefined
              }
              onChangeText={() => {
                setGeneralError(undefined);
              }}
              placeholder={
                method.id === "email"
                  ? strings.enterEmailAddress()
                  : "+1234567890"
              }
              onSubmitEditing={onSendCode}
              validators={targetValidators}
              keyboardType={
                method.id === "email" ? "email-address" : "phone-pad"
              }
              buttons={
                <Button
                  onPress={() => {
                    if (method.id === "app" && authenticatorDetails.sharedKey) {
                      Clipboard.setString(authenticatorDetails.sharedKey);
                      ToastManager.show({
                        message: strings.codeCopied(),
                        context: "local",
                        type: "success"
                      });
                    } else {
                      onSendCode();
                    }
                  }}
                  type={method.id === "app" ? "tertiary" : "transparent"}
                  fontFamily="MEDIUM"
                  fontSize={AppFontSize.xs}
                  iconSize={12}
                  loading={sending}
                  style={{
                    paddingVertical: method.id === "app" ? Spacing.LEVEL_0 : 0,
                    paddingHorizontal:
                      method.id === "app" ? Spacing.LEVEL_0 : 0,
                    marginLeft: Spacing.LEVEL_1,
                    borderRadius: Radius.XXS
                  }}
                  buttonType={{ text: colors.primary.accent }}
                  textStyle={{ marginRight: 0 }}
                  icon={method.id === "app" ? "copy-simple" : undefined}
                  iconFamily="notesnook"
                  title={
                    sending
                      ? null
                      : method.id === "app"
                        ? strings.copy()
                        : `${
                            seconds
                              ? strings.resendCode(seconds as number)
                              : strings.sendCode()
                          }`
                  }
                />
              }
            />

            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                gap: Spacing.LEVEL_1,
                paddingVertical: Spacing.LEVEL_1,
                marginTop: Spacing.LEVEL_3,
                marginBottom: Spacing.LEVEL_0
              }}
            >
              <MethodIcon name="device-mobile-camera" />

              <View
                style={{
                  flex: 1,
                  gap: Spacing.LEVEL_1
                }}
              >
                <Heading fontSize="MD">{strings.enterSixDigitCode()}</Heading>
                <Paragraph fontSize="SM" lineHeight="120%">
                  {codeHelpText[method?.id]}
                </Paragraph>
              </View>
            </View>

            <PinInput
              value={codeValue}
              length={6}
              hasError={!!generalError}
              inputRef={codeInputRef}
              onSubmitEditing={onNext}
              onChangeText={(value) => {
                formRef.current.setValue("code", value);
                setCodeValue(value);
                setGeneralError(undefined);
              }}
              sanitize={(value) => value.replace(/\D/g, "")}
            />

            <InputError error={generalError} />

            <View
              style={{
                gap: Spacing.LEVEL_2,
                marginTop: Spacing.LEVEL_3
              }}
            >
              <Button
                title={enabling ? null : strings.next()}
                type="accent"
                width="100%"
                onPress={onNext}
                loading={enabling}
                style={{
                  borderRadius: Radius.S
                }}
              />

              <Button
                title={strings.change2faMethod()}
                type="plain-outline"
                width="100%"
                onPress={onChangeMethodPress}
                style={{
                  borderRadius: Radius.S
                }}
              />
            </View>
          </>
        )}
      </View>
    </View>
  );
};

export const MFARecoveryCodes = ({
  method,
  onSuccess,
  isSetup = true
}: MFAStepProps) => {
  const { colors } = useThemeColors();
  const [codes, setCodes] = useState([]);
  const [loading, setLoading] = useState(true);

  const codeRows = [] as string[][];
  for (let i = 0; i < codes.length; i += 3) {
    codeRows.push(codes.slice(i, i + 3));
  }

  useEffect(() => {
    (async () => {
      try {
        const codes = await db.mfa.codes();
        if (codes) setCodes(codes);
        setLoading(false);
      } catch (e) {
        const error = e as Error;
        ToastManager.error(error, strings.errorGettingCodes(), "local");
        setLoading(false);
      }
    })();
  }, []);

  const onCopyCodesPress = () => {
    const codeString = codes.join("\n");
    Clipboard.setString(codeString);
    ToastManager.show({
      heading: strings.codesCopied(),
      type: "success",
      context: "local"
    });
  };

  const onSaveToFilePress = async () => {
    try {
      let path;
      let fileName = "notesnook_recoverycodes";
      fileName = sanitizeFilename(fileName, {
        replacement: "_"
      });
      fileName = fileName + ".txt";
      const codeString = codes.join("\n");
      if (Platform.OS === "android") {
        const file = await ScopedStorage.createDocument(
          fileName,
          "text/plain",
          codeString,
          "utf8"
        );
        if (!file) return;
        path = file.uri;
      } else {
        path = await filesystem.checkAndCreateDir("/");
        await RNFetchBlob.fs.writeFile(path + fileName, codeString, "utf8");
        path = path + fileName;
      }

      ToastManager.show({
        heading: strings.codesSaved(),
        type: "success",
        context: "local"
      });
      return path;
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <View
      style={{
        paddingHorizontal: Spacing.LEVEL_2,
        gap: Spacing.LEVEL_3
      }}
    >
      <SheetHeader
        title={strings.saveRecoveryCodes()}
        description={strings.saveRecoveryCodesDesc()}
        separator={false}
      />

      <View>
        {loading ? (
          <LoadingInfo text={strings.gettingRecoveryCodes()} />
        ) : (
          <>
            <View
              style={{
                backgroundColor: colors.secondary.background,
                borderRadius: Radius.S,
                paddingHorizontal: Spacing.LEVEL_2,
                paddingVertical: Spacing.LEVEL_3,
                gap: Spacing.LEVEL_1_10
              }}
            >
              {codeRows.map((row, rowIndex) => (
                <View
                  key={`row-${rowIndex}`}
                  style={{
                    flexDirection: "row",
                    gap: Spacing.LEVEL_2
                  }}
                >
                  {row.map((code, colIndex) => (
                    <Paragraph
                      key={`${rowIndex}-${colIndex}`}
                      fontSize="XS"
                      lineHeight="100%"
                      color={colors.primary.heading}
                      style={{ flex: 1 }}
                    >
                      {code}
                    </Paragraph>
                  ))}
                  {row.length < 3
                    ? Array.from({ length: 3 - row.length }).map((_, idx) => (
                        <View
                          key={`empty-${rowIndex}-${idx}`}
                          style={{ flex: 1 }}
                        />
                      ))
                    : null}
                </View>
              ))}
            </View>

            <View
              style={{
                marginTop: Spacing.LEVEL_3,
                gap: Spacing.LEVEL_1
              }}
            >
              <Button
                title={strings.copyCodes()}
                type="secondary-simple"
                width="100%"
                icon="copy-simple"
                iconFamily="notesnook"
                iconSize={16}
                buttonType={{ text: colors.primary.accent }}
                onPress={onCopyCodesPress}
                style={{ borderRadius: Radius.S }}
              />
              <Button
                title={strings.saveToFile()}
                type={isSetup ? "secondary-simple" : "accent"}
                width="100%"
                icon="download-simple"
                iconFamily="notesnook"
                iconSize={16}
                buttonType={
                  isSetup ? { text: colors.primary.accent } : undefined
                }
                onPress={onSaveToFilePress}
                style={{ borderRadius: Radius.S }}
              />
              {isSetup ? (
                <Button
                  title={strings.next()}
                  type="accent"
                  width="100%"
                  onPress={() => onSuccess?.(method)}
                  style={{ borderRadius: Radius.S }}
                />
              ) : null}
            </View>
          </>
        )}
      </View>
    </View>
  );
};

MFARecoveryCodes.present = (methodId: MFAMethod["id"]) => {
  presentSheet({
    component: <MFARecoveryCodes method={{ id: methodId }} isSetup={false} />
  });
};

const MFASuccess = ({ recovery }: MFAStepProps) => {
  const onDonePress = () => {
    eSendEvent(eCloseSheet);
  };

  const onSecondaryMethodPress = () => {
    MFASheet.present(true);
  };

  return (
    <View
      style={{
        paddingHorizontal: Spacing.LEVEL_2,
        gap: Spacing.LEVEL_3
      }}
    >
      <StatusHeader
        success
        title={
          recovery
            ? strings.fallbackMethodEnabled()
            : strings.twoFactorAuthEnabled()
        }
        description={strings.accountIsSecure()}
      />

      <View
        style={{
          width: "100%",
          gap: Spacing.LEVEL_2
        }}
      >
        <Button
          title={strings.done()}
          type="accent"
          width="100%"
          onPress={onDonePress}
          style={{
            borderRadius: Radius.S
          }}
        />

        {!recovery ? (
          <Button
            title={strings.secondary2faMethod()}
            type="plain-outline"
            width="100%"
            onPress={onSecondaryMethodPress}
            style={{
              borderRadius: Radius.S
            }}
          />
        ) : null}
      </View>
    </View>
  );
};

export const MFASheet = ({ recovery }: { recovery?: boolean }) => {
  const [step, setStep] = useState<MFAStep>({
    id: "mfapick",
    props: {
      recovery: recovery
    }
  });

  const steps: { [name: string]: JSX.Element } = {
    mfapick: (
      <MFAMethodsPickerStep
        recovery={recovery}
        onSuccess={(method) => {
          setStep({
            id: "setup",
            props: {
              method: method
            }
          });
        }}
      />
    ),
    setup: (
      <MFASetup
        recovery={recovery}
        setStep={setStep}
        {...step.props}
        onSuccess={(method) => {
          setStep({
            id: "recoveryCodes",
            props: {
              method: method
            }
          });
        }}
      />
    ),
    recoveryCodes: (
      <MFARecoveryCodes
        recovery={recovery}
        {...step.props}
        onSuccess={(method) => {
          setStep({
            id: "success",
            props: {
              method: method
            }
          });
        }}
      />
    ),
    success: <MFASuccess {...step.props} recovery={recovery} />
  };

  return <View>{steps[step.id]}</View>;
};

MFASheet.present = (recovery?: boolean) => {
  presentSheet({
    component: <MFASheet recovery={recovery} />
  });
};
