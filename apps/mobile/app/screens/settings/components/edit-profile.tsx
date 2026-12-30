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
import React, { useRef, useState } from "react";
import { TextInput, View } from "react-native";
import {
  openCamera,
  openPicker,
  Options
} from "react-native-image-crop-picker";
import { db } from "../../../common/database";
import { Radius, Spacing } from "../../../common/design/spacing";
import { Button } from "../../../components/ui/button";
import { presentDialog } from "../../../components/dialog/functions";
import FormInput, {
  createFormRef
} from "../../../components/ui/input/form-input";
import { Pressable } from "../../../components/ui/pressable";
import { ToastManager } from "../../../services/event-manager";
import Navigation from "../../../services/navigation";
import { useSettingStore } from "../../../stores/use-setting-store";
import { useUserStore } from "../../../stores/use-user-store";
import { ProfileAvatar } from "./profile-avatar";
import { ProfilePhotoSheet } from "./profile-photo-sheet";

const AVATAR_SIZE = 105;
const PICKER_OPTIONS = {
  width: 512,
  height: 512,
  cropping: true,
  cropperCircleOverlay: true,
  mediaType: "photo",
  includeBase64: true
} satisfies Options;

export const EditProfile = () => {
  const profile = useUserStore((state) => state.profile);
  const formRef = useRef(
    createFormRef({
      fullName: profile?.fullName || ""
    })
  );
  const nameInputRef = useRef<TextInput>(null);
  const [name, setName] = useState(profile?.fullName || "");
  const [profilePicture, setProfilePicture] = useState(profile?.profilePicture);
  const [loading, setLoading] = useState(false);
  const isPicking = useRef(false);

  const isDirty =
    name.trim() !== (profile?.fullName || "").trim() ||
    profilePicture !== profile?.profilePicture;

  const onPickImage = async (source: "gallery" | "camera") => {
    if (isPicking.current) return;
    isPicking.current = true;
    try {
      useSettingStore.getState().setAppDidEnterBackgroundForAction(true);
      const image = await (source === "camera" ? openCamera : openPicker)(
        PICKER_OPTIONS
      );
      setProfilePicture(
        image.data ? `data:${image.mime};base64,${image.data}` : image.path
      );
    } catch (e) {
      if ((e as { code?: string }).code !== "E_PICKER_CANCELLED") {
        ToastManager.error(e as Error, undefined, "global");
      }
    } finally {
      isPicking.current = false;
    }
  };

  const onRemovePhoto = () => {
    presentDialog({
      title: strings.removeProfilePicture(),
      paragraph: strings.removeProfilePictureConfirmation(),
      positiveText: strings.remove(),
      positiveType: "destructive",
      negativeText: strings.cancel(),
      positivePress: async () => {
        await db.settings.setProfile({ profilePicture: undefined });
        useUserStore.setState({
          profile: db.settings.getProfile()
        });
        setProfilePicture(undefined);
        ToastManager.show({
          heading: strings.profilePictureRemoved(),
          type: "success",
          context: "global"
        });
      }
    });
  };

  const onSave = async () => {
    try {
      setLoading(true);
      const fullName = formRef.current.getValue("fullName").trim();
      await db.settings.setProfile({
        fullName: fullName || undefined,
        profilePicture: profilePicture || undefined
      });
      useUserStore.setState({
        profile: db.settings.getProfile()
      });
      ToastManager.show({
        heading: strings.fullNameUpdated(),
        type: "success",
        context: "global"
      });
      Navigation.goBack();
    } catch (e) {
      ToastManager.error(e as Error, undefined, "global");
    } finally {
      setLoading(false);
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
      <View
        style={{
          gap: Spacing.LEVEL_3,
          alignItems: "center"
        }}
      >
        <Pressable
          type="transparent"
          onPress={() => ProfilePhotoSheet.present(onPickImage)}
          style={{
            width: AVATAR_SIZE,
            height: AVATAR_SIZE,
            borderRadius: AVATAR_SIZE
          }}
        >
          <ProfileAvatar
            size={AVATAR_SIZE}
            uri={profilePicture}
            badgeStyle={{ right: 5, bottom: 10 }}
          />
        </Pressable>

        <FormInput
          name="fullName"
          formRef={formRef}
          fwdRef={nameInputRef}
          label={strings.name()}
          placeholder={strings.name()}
          wrapperStyle={{ width: "100%" }}
          onChangeText={setName}
          onSubmitEditing={onSave}
        />
      </View>

      <Button
        title={strings.saveChanges()}
        type="accent"
        loading={loading}
        disabled={!isDirty}
        onPress={onSave}
        style={{ width: "100%", borderRadius: Radius.S }}
      />

      {profilePicture ? (
        <Button
          title={strings.removePhoto()}
          type="errorShade"
          onPress={onRemovePhoto}
          style={{ width: "100%", borderRadius: Radius.S }}
        />
      ) : null}
    </View>
  );
};

export default EditProfile;
