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

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AppStateStatus,
  Platform,
  TextInput,
  useWindowDimensions,
  View
} from "react-native";
//@ts-ignore
import { useThemeColors } from "@notesnook/theme";
import { DatabaseLogger } from "../../common/database";
import {
  decrypt,
  encrypt,
  getCryptoKey,
  getDatabaseKey,
  setAppLockVerificationCipher,
  validateAppLockPassword
} from "../../common/database/encryption";
import { MMKV } from "../../common/database/mmkv";
import { Radius, Spacing } from "../../common/design/spacing";
import { useAppState } from "../../hooks/use-app-state";
import useGlobalSafeAreaInsets from "../../hooks/use-global-safe-area-insets";
import BiometricService from "../../services/biometrics";
import { DDS } from "../../services/device-detection";
import { ToastManager } from "../../services/event-manager";
import SettingsService from "../../services/settings";
import { useSettingStore } from "../../stores/use-setting-store";
import { useUserStore } from "../../stores/use-user-store";
import { NotesnookModule } from "../../utils/notesnook-module";
import { Toast } from "../toast";
import { Button } from "../ui/button";
import AppIcon from "../ui/AppIcon";
import CirclesBackground from "../ui/circles-background";
import Input from "../ui/input";
import { Pressable } from "../ui/pressable";
import Heading from "../ui/typography/heading";
import Paragraph from "../ui/typography/paragraph";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { strings } from "@notesnook/intl";
import { editorController } from "../../screens/editor/tiptap/utils";
import { useTabStore } from "../../screens/editor/tiptap/use-tab-store";
import { PASSWORD_PLACEHOLDER } from "../../utils/constants";

const LOCK_RINGS = [
  { r: 50, opacity: 0.05 },
  { r: 39, opacity: 0.07 },
  { r: 28.5, opacity: 0.1 },
  { r: 19.5, opacity: 1 }
];

const getUser = () => {
  const user = MMKV.getString("user");
  if (user) {
    return JSON.parse(user);
  }
};

const verifyUserPassword = async (password: string) => {
  try {
    await getDatabaseKey();
    const key = await getCryptoKey();
    const user = getUser();
    const cipher = await encrypt(
      {
        key: key,
        salt: user.salt
      },
      "notesnook"
    );
    const plainText = await decrypt({ password }, cipher);
    return plainText === "notesnook";
  } catch (e) {
    DatabaseLogger.error(e as Error);
    return false;
  }
};

const AppLocked = () => {
  const initialLaunchBiometricRequest = useRef(true);
  const { colors } = useThemeColors();
  const user = getUser();
  const appLocked = useUserStore((state) => state.appLocked);
  const lockApp = useUserStore((state) => state.lockApp);
  const deviceMode = useSettingStore((state) => state.deviceMode);
  const passwordInputRef = useRef<TextInput>(null);
  const password = useRef<string>(undefined);
  const appState = useAppState();
  const lastAppState = useRef<AppStateStatus>(appState);
  const biometricUnlockAwaitingUserInput = useRef(false);
  const { height } = useWindowDimensions();
  const insets = useGlobalSafeAreaInsets();
  const [invalid, setInvalid] = useState(false);
  const appLockHasPasswordSecurity = useSettingStore(
    (state) => state.settings.appLockHasPasswordSecurity
  );
  const biometricsAuthEnabled = useSettingStore(
    (state) =>
      state.settings.biometricsAuthEnabled === true ||
      (state.settings.biometricsAuthEnabled === undefined &&
        !state.settings.appLockHasPasswordSecurity)
  );

  const hasPassword = !!user || appLockHasPasswordSecurity;
  const isTablet = deviceMode ? deviceMode !== "mobile" : DDS.isTab;

  const onUnlockAppRequested = useCallback(async () => {
    editorController.current?.commands.blur(useTabStore.getState().currentTab);
    editorController.current?.commands.blurPassInput();

    if (
      !biometricsAuthEnabled ||
      !(await BiometricService.isBiometryAvailable())
    ) {
      return;
    }

    biometricUnlockAwaitingUserInput.current = true;

    if (Platform.OS === "android") {
      const activityName = await NotesnookModule.getActivityName();
      if (
        activityName !== "MainActivity" &&
        activityName !== "NotePreviewConfigureActivity"
      )
        return;
    }
    useSettingStore.getState().setRequestBiometrics(true);

    const unlocked = await BiometricService.validateUser(
      strings.unlockToAccessNotes(),
      ""
    );
    if (unlocked) {
      lockApp(false);
      password.current = undefined;
    }
    biometricUnlockAwaitingUserInput.current = false;
    setTimeout(() => {
      if (biometricUnlockAwaitingUserInput.current) return;
      useSettingStore.getState().setRequestBiometrics(false);
    }, 500);
  }, [biometricsAuthEnabled, lockApp]);

  const onSubmit = async () => {
    if (!password.current) return;
    try {
      const unlocked = appLockHasPasswordSecurity
        ? await validateAppLockPassword(password.current)
        : await verifyUserPassword(password.current);
      if (unlocked) {
        if (!appLockHasPasswordSecurity) {
          await setAppLockVerificationCipher(password.current);
          SettingsService.set({
            appLockHasPasswordSecurity: true
          });
          DatabaseLogger.info("App lock migrated to password security");
        }

        lockApp(false);
        password.current = undefined;
      } else {
        setInvalid(true);
        passwordInputRef.current?.blur();
        ToastManager.show({
          heading: strings.invalid("password"),
          type: "error",
          context: "local"
        });
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    const prevState = lastAppState.current;
    lastAppState.current = appState;

    if (
      appState === "active" &&
      (prevState === "background" || initialLaunchBiometricRequest.current)
    ) {
      if (SettingsService.shouldLockAppOnEnterForeground()) {
        if (useSettingStore.getState().appDidEnterBackgroundForAction) {
          useSettingStore.getState().setAppDidEnterBackgroundForAction(false);
          return;
        }

        DatabaseLogger.info("Locking app on entering foreground");

        useUserStore.getState().lockApp(true);
      }
      if (
        !(
          biometricUnlockAwaitingUserInput.current ||
          useUserStore.getState().disableAppLockRequests ||
          !appLocked ||
          useSettingStore.getState().requestBiometrics ||
          useSettingStore.getState().appDidEnterBackgroundForAction
        )
      ) {
        initialLaunchBiometricRequest.current = false;
        DatabaseLogger.info("Biometric unlock request");
        onUnlockAppRequested();
      }
    } else {
      SettingsService.appEnteredBackground();
    }
  }, [appState, onUnlockAppRequested, appLocked]);

  return appLocked ? (
    <KeyboardAwareScrollView
      style={{
        backgroundColor: colors.primary.background,
        width: "100%",
        height: "100%",
        position: "absolute",
        zIndex: 999
      }}
      contentContainerStyle={{
        minHeight: height,
        paddingTop: insets.top + Spacing.LEVEL_8,
        paddingBottom: insets.bottom + Spacing.LEVEL_8,
        paddingHorizontal: Spacing.LEVEL_3
      }}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
    >
      <View
        style={{
          width: isTablet ? "50%" : "100%",
          alignSelf: "center",
          gap: Spacing.LEVEL_7
        }}
      >
        <View
          style={{
            alignItems: "center",
            gap: Spacing.LEVEL_5
          }}
        >
          <Pressable
            type="transparent"
            noborder
            onPress={onUnlockAppRequested}
            style={{ width: "auto" }}
          >
            <CirclesBackground size={176} rings={LOCK_RINGS}>
              <AppIcon
                name="fingerprint-simple"
                iconFamily="notesnook"
                size={32}
                color={colors.primary.accentForeground}
              />
            </CirclesBackground>
          </Pressable>

          <View
            style={{
              alignItems: "center",
              gap: Spacing.LEVEL_1
            }}
          >
            <Heading size={24} style={{ textAlign: "center" }}>
              {strings.unlockNotes()}
            </Heading>
            <Paragraph fontSize="SM" style={{ textAlign: "center" }}>
              {strings.verifyItsYou()}
            </Paragraph>
          </View>
        </View>

        <View
          style={{
            width: "100%",
            gap: Spacing.LEVEL_2
          }}
        >
          {hasPassword ? (
            <>
              <Input
                fwdRef={passwordInputRef}
                secureTextEntry
                keyboardType={"default"}
                onLayout={async () => {
                  if (
                    !biometricsAuthEnabled ||
                    !(await BiometricService.isBiometryAvailable())
                  ) {
                    setTimeout(() => {
                      passwordInputRef.current?.focus();
                    }, 32);
                  }
                }}
                placeholder={PASSWORD_PLACEHOLDER}
                containerStyle={
                  invalid ? { borderColor: colors.error.border } : undefined
                }
                onChangeText={(v) => {
                  password.current = v;
                  setInvalid(false);
                }}
                onSubmit={() => {
                  onSubmit();
                }}
              />
              <Button
                title={strings.continue()}
                type="accent"
                onPress={onSubmit}
                width="100%"
                style={{
                  borderRadius: Radius.S
                }}
              />
            </>
          ) : null}

          {biometricsAuthEnabled ? (
            <Button
              title={strings.unlockWithBiometrics()}
              onPress={onUnlockAppRequested}
              icon={hasPassword ? "fingerprint-simple" : undefined}
              iconFamily="notesnook"
              type={hasPassword ? "transparent" : "accent"}
              width={hasPassword ? undefined : "100%"}
              style={{
                borderRadius: Radius.S
              }}
            />
          ) : null}
        </View>
      </View>
      <Toast context="local" />
    </KeyboardAwareScrollView>
  ) : null;
};

export default AppLocked;
