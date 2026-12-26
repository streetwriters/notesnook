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
import React, { useCallback, useEffect, useRef, useState } from "react";
import { TextInput, View } from "react-native";
import { db } from "../../../common/database";
import { Radius, Spacing } from "../../../common/design/spacing";
import { Button } from "../../../components/ui/button";
import FormInput, {
  createFormRef,
  InputError,
  validators
} from "../../../components/ui/input/form-input";
import PinInput from "../../../components/ui/pin-input";
import Heading from "../../../components/ui/typography/heading";
import Paragraph from "../../../components/ui/typography/paragraph";
import { eSendEvent, ToastManager } from "../../../services/event-manager";
import Navigation from "../../../services/navigation";
import { eUserLoggedIn } from "../../../utils/events";

enum EmailChangeSteps {
  verify,
  changeEmail
}

const RESEND_TIMEOUT = 30;

export const ChangeEmail = () => {
  const { colors } = useThemeColors();
  const [step, setStep] = useState(EmailChangeSteps.verify);
  const formRef = useRef(
    createFormRef({
      email: "",
      password: ""
    })
  );
  const [loading, setLoading] = useState(false);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string>();
  const [resendSeconds, setResendSeconds] = useState(RESEND_TIMEOUT);
  const emailInputRef = useRef<TextInput>(null);
  const passInputRef = useRef<TextInput>(null);
  const codeInputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (step !== EmailChangeSteps.changeEmail || resendSeconds <= 0) return;
    const timer = setTimeout(() => {
      setResendSeconds((seconds) => seconds - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [step, resendSeconds]);

  const onResend = useCallback(async () => {
    if (resendSeconds > 0) return;
    try {
      const { email } = formRef.current.getValues();
      await db.user?.sendVerificationEmail(email);
      setResendSeconds(RESEND_TIMEOUT);
    } catch (e) {
      setCodeError((e as Error).message);
    }
  }, [resendSeconds]);

  const onSubmit = async () => {
    try {
      if (step === EmailChangeSteps.verify) {
        const hasEmailError = formRef.current.validateField("email");
        const hasPasswordError = formRef.current.validateField("password");
        if (hasEmailError || hasPasswordError) return;

        const { email, password } = formRef.current.getValues();

        setLoading(true);
        const verified = await db.user?.verifyPassword(password);
        if (!verified) throw new Error(strings.passwordIncorrect());
        await db.user?.sendVerificationEmail(email);
        setStep(EmailChangeSteps.changeEmail);
        setResendSeconds(RESEND_TIMEOUT);
        formRef.current.clearErrors();
        setCode("");
        setLoading(false);
      } else {
        if (code.length !== 6) {
          setCodeError(strings.enterSixDigitCode());
          return;
        }
        const { email, password } = formRef.current.getValues();

        setLoading(true);
        await db.user?.changeEmail(email, password, code);
        eSendEvent(eUserLoggedIn);
        ToastManager.show({
          heading: strings.emailUpdated(email),
          type: "success",
          context: "global"
        });
        Navigation.goBack();
        setLoading(false);
      }
    } catch (e) {
      setLoading(false);
      const error = e as Error;

      if (step === EmailChangeSteps.verify) {
        if (error.message === strings.passwordIncorrect()) {
          formRef.current.setError("password", error.message);
        } else {
          formRef.current.setError("email", error.message);
        }
        return;
      } else {
        setCodeError(error.message);
        return;
      }
    }
  };

  return (
    <View
      style={{
        paddingHorizontal: Spacing.LEVEL_3,
        paddingTop: Spacing.LEVEL_4,
        gap: Spacing.LEVEL_4
      }}
    >
      {step === EmailChangeSteps.verify ? (
        <View
          style={{
            gap: Spacing.LEVEL_2
          }}
        >
          <FormInput
            name="email"
            formRef={formRef}
            label={strings.enterNewEmail()}
            fwdRef={emailInputRef}
            placeholder={strings.enterEmail()}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            validators={[
              validators.required(strings.emailRequired()),
              validators.email(strings.enterValidEmail())
            ]}
            onSubmitEditing={() => {
              passInputRef.current?.focus();
            }}
          />
          <FormInput
            name="password"
            label={strings.enterAccountPassword()}
            formRef={formRef}
            fwdRef={passInputRef}
            placeholder={strings.password()}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="password"
            validators={[validators.required(strings.passwordRequired())]}
            onSubmitEditing={onSubmit}
          />
        </View>
      ) : (
        <View
          style={{
            gap: Spacing.LEVEL_2
          }}
        >
          <View
            style={{
              gap: Spacing.LEVEL_0_6
            }}
          >
            <Heading fontSize="MD">{strings.verifyCurrentEmail()}</Heading>
            <Paragraph fontSize="XS" lineHeight="130%">
              {strings.verifyCurrentEmailDesc()}
            </Paragraph>
          </View>
          <View>
            <Paragraph
              fontSize="XS"
              color={colors.secondary.paragraph}
              style={{ marginBottom: Spacing.LEVEL_1 }}
            >
              {strings.enterCode()}
            </Paragraph>
            <PinInput
              value={code}
              length={6}
              filled
              autoFocus
              hasError={!!codeError}
              inputRef={codeInputRef}
              onSubmitEditing={onSubmit}
              onChangeText={(value) => {
                setCode(value);
                setCodeError(undefined);
              }}
              sanitize={(value) => value.replace(/\D/g, "")}
            />
            <InputError error={codeError} />
          </View>

          <Paragraph
            fontSize="SM"
            lineHeight="100%"
            onPress={onResend}
            color={
              resendSeconds > 0
                ? colors.secondary.paragraph
                : colors.primary.accent
            }
          >
            {resendSeconds > 0
              ? strings.resend2faCode(`${resendSeconds}`)
              : strings.resendCode()}
          </Paragraph>
        </View>
      )}

      <Button
        title={
          loading
            ? undefined
            : step === EmailChangeSteps.verify
              ? strings.continue()
              : strings.verify()
        }
        type="accent"
        style={{
          width: "100%",
          borderRadius: Radius.S
        }}
        loading={loading}
        onPress={onSubmit}
      />
    </View>
  );
};
