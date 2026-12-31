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
import React, { useRef, useState } from "react";
import { View } from "react-native";
import { TextInput } from "react-native-gesture-handler";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { db } from "../../common/database";
import { Radius, Spacing } from "../../common/design/spacing";
import BackupService from "../../services/backup";
import { ToastManager } from "../../services/event-manager";
import Navigation from "../../services/navigation";
import { useUserStore } from "../../stores/use-user-store";
import { Dialog } from "../dialog";
import { endProgress, startProgress } from "../dialogs/progress";
import RecoveryKeySheet from "../sheets/recovery-key";
import AppIcon from "../ui/AppIcon";
import { Button } from "../ui/button";
import FormInput, {
  createFormRef,
  InputError,
  validators
} from "../ui/input/form-input";
import { Notice } from "../ui/notice";
import Paragraph from "../ui/typography/paragraph";

export const ChangePassword = () => {
  const { colors } = useThemeColors();
  const formRef = useRef(
    createFormRef({
      oldPassword: "",
      password: ""
    })
  );
  const oldPasswordInputRef = useRef<TextInput>(null);
  const passwordInputRef = useRef<TextInput>(null);
  const confirmPasswordInputRef = useRef<TextInput>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const user = useUserStore((state) => state.user);

  const changePassword = async () => {
    setError(undefined);
    formRef.current.clearErrors();

    if (!user?.isEmailConfirmed) {
      setError(strings.emailNotConfirmedDesc());
      return;
    }
    if (!formRef.current.validate()) {
      return;
    }

    const values = formRef.current.getValues();

    setLoading(true);
    try {
      const result = await BackupService.run(
        true,
        "change-password-dialog",
        "partial",
        false
      );
      if (result.error) {
        throw new Error(strings.backupFailed() + `: ${result.error}`);
      }

      startProgress({
        title: strings.changingPassword(),
        paragraph: strings.doNotCloseApp()
      });

      const passwordChanged = await db.user.changePassword(
        values.oldPassword,
        values.password
      );

      if (!passwordChanged) {
        throw new Error(strings.couldNotChangePassword());
      }

      endProgress();
      ToastManager.show({
        heading: strings.passwordChangedSuccessfully(),
        type: "success",
        context: "global"
      });
      setLoading(false);
      Navigation.goBack();
      RecoveryKeySheet.present();
    } catch (e) {
      const message = (e as Error).message;
      endProgress();
      setLoading(false);

      if (/old password/i.test(message)) {
        formRef.current.setError("oldPassword", message);
      } else {
        ToastManager.show({
          heading: strings.couldNotChangePassword(),
          message,
          type: "error",
          context: "global"
        });
      }
    }
  };

  return (
    <KeyboardAwareScrollView
      style={{
        width: "100%"
      }}
      contentContainerStyle={{
        paddingHorizontal: Spacing.LEVEL_3,
        paddingVertical: Spacing.LEVEL_4,
        gap: Spacing.LEVEL_2
      }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <Dialog context="change-password-dialog" />
      <FormInput
        name="oldPassword"
        label={strings.oldPassword()}
        formRef={formRef}
        fwdRef={oldPasswordInputRef}
        loading={loading}
        validators={[validators.required(strings.currentPasswordRequired())]}
        returnKeyLabel="Next"
        returnKeyType="next"
        secureTextEntry
        autoComplete="password"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={"•••••••••"}
        onSubmitEditing={() => {
          passwordInputRef.current?.focus();
        }}
      />

      <FormInput
        name="password"
        label={strings.newPassword()}
        formRef={formRef}
        fwdRef={passwordInputRef}
        loading={loading}
        validators={[validators.required(strings.passwordRequired())]}
        returnKeyLabel={strings.next()}
        returnKeyType="next"
        secureTextEntry
        autoComplete="password"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={"•••••••••"}
        onSubmitEditing={() => {
          confirmPasswordInputRef.current?.focus();
        }}
      />

      <FormInput
        name="confirmPassword"
        label={strings.confirmPassword()}
        formRef={formRef}
        fwdRef={confirmPasswordInputRef}
        loading={loading}
        validators={[
          validators.required(strings.confirmPasswordRequired()),
          validators.matchField("password", strings.passwordNotMatched())
        ]}
        returnKeyLabel={strings.done()}
        returnKeyType="done"
        secureTextEntry
        autoComplete="password"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={"•••••••••"}
        onSubmitEditing={() => {
          changePassword();
        }}
      />

      <InputError error={error} />

      <Notice text={strings.changePasswordNotice()} type="alert" size="small" />

      <View
        style={{
          padding: Spacing.LEVEL_2,
          borderRadius: Radius.S,
          backgroundColor: colors.secondary.background
        }}
      >
        <Paragraph fontSize="XS" lineHeight="130%">
          {strings.changePasswordNotice2()}
        </Paragraph>
      </View>

      <Button
        style={{
          width: "100%",
          marginTop: Spacing.LEVEL_1,
          borderRadius: Radius.S
        }}
        loading={loading}
        onPress={changePassword}
        type="accent"
        title={loading ? null : strings.changePasswordConfirm()}
      />
      <View
        style={{
          flexDirection: "row",
          gap: Spacing.LEVEL_1,
          alignItems: "center",
          alignSelf: "center",
          marginTop: Spacing.LEVEL_0
        }}
      >
        <AppIcon
          size={16}
          name="shield-check"
          iconFamily="notesnook"
          color={colors.primary.icon}
        />
        <Paragraph fontSize="SM" lineHeight="100%">
          {strings.yourSecurityIsPriority()}
        </Paragraph>
      </View>
    </KeyboardAwareScrollView>
  );
};
