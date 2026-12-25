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
import { View } from "react-native";
import { ScrollView } from "react-native-actions-sheet";
import { Radius, Spacing } from "../../../common/design/spacing";
import { db } from "../../../common/database";
import { ToastManager, presentSheet } from "../../../services/event-manager";
import { Button } from "../../ui/button";
import FormInput, {
  createFormRef,
  validators
} from "../../ui/input/form-input";
import LineSeparator from "../../ui/seperator/line-separator";
import Heading from "../../ui/typography/heading";
import { OptionItem } from "../option-sheet";
import { SheetHeader } from "../sheet-header";

const getExpiryOptions = () => [
  { label: strings.expiryOneDay(), value: 24 * 60 * 60 * 1000 },
  { label: strings.expiryOneWeek(), value: 7 * 24 * 60 * 60 * 1000 },
  { label: strings.expiryOneMonth(), value: 30 * 24 * 60 * 60 * 1000 },
  { label: strings.expiryOneYear(), value: 365 * 24 * 60 * 60 * 1000 },
  { label: strings.never(), value: -1 }
];

type ApiKeyFormProps = {
  onCreated: (key?: string) => void;
};

export function ApiKeyForm({ onCreated }: ApiKeyFormProps) {
  const formRef = useRef(
    createFormRef({
      keyName: ""
    })
  );
  const [selectedExpiry, setSelectedExpiry] = useState(
    getExpiryOptions()[2].value
  );
  const [isCreating, setIsCreating] = useState(false);

  const handleCreate = async () => {
    try {
      if (formRef.current.validateField("keyName")) {
        return;
      }

      const keyName = formRef.current.getValue("keyName").trim();

      setIsCreating(true);
      await db.inboxApiKeys.create(keyName, selectedExpiry);
      let createdKey: string | undefined;
      try {
        const keys = await db.inboxApiKeys.get();
        createdKey = keys
          ?.slice()
          .sort((a, b) => b.dateCreated - a.dateCreated)[0]?.key;
      } catch (e) {
        // the key was created; only fetching it for display failed
      }
      onCreated(createdKey);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      ToastManager.show({
        message: strings.failedToCreateApiKey(message),
        type: "error"
      });
      formRef.current.setError(
        "keyName",
        message || strings.failedToCreateApiKey("")
      );
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <View style={{ gap: Spacing.LEVEL_3 }}>
      <View style={{ gap: Spacing.LEVEL_1 }}>
        <SheetHeader
          title={strings.createApiKey()}
          description={strings.createApiKeyDesc()}
          icon="key"
          separator={false}
        />

        <FormInput
          name="keyName"
          formRef={formRef}
          label={strings.keyName()}
          placeholder={strings.exampleKeyName()}
          validators={[validators.required(strings.enterKeyName())]}
          containerStyle={{ borderRadius: Radius.XS }}
          onChangeText={() => {
            formRef.current.setError("keyName", undefined);
          }}
          onSubmitEditing={handleCreate}
        />
      </View>

      <LineSeparator />

      <View style={{ gap: Spacing.LEVEL_2 }}>
        <Heading fontSize="MD" lineHeight="100%">
          {strings.expiresIn()}
        </Heading>
        <View style={{ gap: Spacing.LEVEL_2 }}>
          {getExpiryOptions().map((option) => (
            <OptionItem
              key={option.label}
              title={option.label}
              selected={selectedExpiry === option.value}
              onPress={() => setSelectedExpiry(option.value)}
            />
          ))}
        </View>
      </View>

      <Button
        title={isCreating ? strings.creating() : strings.create()}
        type="accent"
        width="100%"
        loading={isCreating}
        disabled={isCreating}
        onPress={handleCreate}
        style={{ borderRadius: Radius.S, marginTop: -Spacing.LEVEL_0 }}
      />
    </View>
  );
}

type AddApiKeySheetProps = {
  close?: (ctx?: string | undefined) => void;
  onAdd: () => void;
};

export default function AddApiKeySheet({ close, onAdd }: AddApiKeySheetProps) {
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.LEVEL_2 }}>
      <ApiKeyForm
        onCreated={() => {
          ToastManager.show({
            message: strings.apiKeyCreatedSuccessfully(),
            type: "success"
          });
          onAdd();
          close?.();
        }}
      />
    </ScrollView>
  );
}

AddApiKeySheet.present = (onAdd: () => void) => {
  presentSheet({
    component: (ref, close, _update) => (
      <AddApiKeySheet close={close} onAdd={onAdd} />
    )
  });
};
