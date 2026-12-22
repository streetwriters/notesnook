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

import { isServerCompatible } from "@notesnook/core";
import { strings } from "@notesnook/intl";
import React, { useRef, useState } from "react";
import { View } from "react-native";
import isURL from "validator/lib/isURL";
import { presentDialog } from "../../../components/dialog/functions";
import { Button } from "../../../components/ui/button";
import {
  createFormRef,
  FormInput
} from "../../../components/ui/input/form-input";
import { Notice } from "../../../components/ui/notice";
import { ToastManager } from "../../../services/event-manager";
import SettingsService from "../../../services/settings";
import { HostId, HostIds } from "../../../stores/use-setting-store";
import { useUserStore } from "../../../stores/use-user-store";
import { Radius, Spacing } from "../../../common/design/spacing";

export const ServerIds = [
  "notesnook-sync",
  "auth",
  "sse",
  "monograph"
] as const;
export type ServerId = (typeof ServerIds)[number];
type Server = {
  id: ServerId;
  host: HostId;
  title: string;
  example: string;
  description: string;
  versionEndpoint: string;
};
type VersionResponse = {
  version: number;
  id: string;
  instance: string;
};
const getServers = (): Server[] => [
  {
    id: "notesnook-sync",
    host: "API_HOST",
    title: strings.syncServer(),
    example: "http://localhost:4326",
    description: strings.syncServerDesc(),
    versionEndpoint: "/version"
  },
  {
    id: "auth",
    host: "AUTH_HOST",
    title: strings.authServer(),
    example: "http://localhost:5326",
    description: strings.authServerDesc(),
    versionEndpoint: "/version"
  },
  {
    id: "sse",
    host: "SSE_HOST",
    title: strings.sseServer(),
    example: "http://localhost:7326",
    description: strings.sseServerDesc(),
    versionEndpoint: "/version"
  },
  {
    id: "monograph",
    host: "MONOGRAPH_HOST",
    title: strings.monographServer(),
    example: "http://localhost:6326",
    description: strings.monographServerDesc(),
    versionEndpoint: "/api/version"
  }
];
export function ServersConfiguration() {
  const [success, setSuccess] = useState<boolean>();
  const isLoggedIn = useUserStore((state) => !!state.user);
  const formRef = useRef(
    createFormRef(
      Object.fromEntries(
        HostIds.map((host) => [
          host,
          SettingsService.getProperty("serverUrls")?.[host] || ""
        ])
      )
    )
  );

  const testConnection = async () => {
    formRef.current.clearErrors();
    for (const server of getServers()) {
      const url = formRef.current.getValue(server.host).trim();
      try {
        if (!url) throw new Error(strings.allServerUrlsRequired());
        if (formRef.current.validateField(server.host)) return;
        const version = await fetch(`${url}${server.versionEndpoint}`)
          .then((r) => r.json() as Promise<VersionResponse>)
          .catch(() => undefined);
        if (!version)
          throw new Error(`${strings.couldNotConnectTo(server.title)}`);
        if (version.id !== server.id)
          throw new Error(`${strings.incorrectServerUrl(url, server.title)}.`);
        if (!isServerCompatible(version.version))
          throw new Error(strings.serverVersionMismatch(server.title, url));
      } catch (e) {
        formRef.current.setError(server.host, (e as Error).message);
        return;
      }
    }
    setSuccess(true);
    ToastManager.show({
      heading: strings.connectedToServer(),
      type: "success"
    });
  };

  return (
    <View
      style={{
        paddingHorizontal: Spacing.LEVEL_3,
        paddingTop: Spacing.LEVEL_4,
        gap: Spacing.LEVEL_3
      }}
    >
      {isLoggedIn ? (
        <Notice
          text={strings.logoutToChangeServerUrls()}
          type="alert"
          size="small"
        />
      ) : null}

      <View style={{ gap: Spacing.LEVEL_2 }}>
        {getServers().map((server) => (
          <FormInput
            key={server.id}
            name={server.host}
            formRef={formRef}
            label={server.title}
            outlined
            editable={!isLoggedIn}
            placeholder={`e.g. ${server.example}`}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            validators={[
              (value: string) =>
                !value?.trim() ||
                isURL(value.trim(), {
                  allow_underscores: true,
                  require_tld: false
                })
                  ? undefined
                  : strings.enterValidUrl()
            ]}
            onChangeText={() => setSuccess(false)}
          />
        ))}
      </View>

      <Button
        disabled={isLoggedIn}
        type="secondary-simple"
        width="100%"
        style={{ borderRadius: Radius.S }}
        onPress={testConnection}
        title={strings.testConnection()}
      />

      <Button
        type="accent"
        disabled={isLoggedIn}
        width="100%"
        style={{ borderRadius: Radius.S }}
        onPress={async () => {
          if (!success) {
            ToastManager.show({
              heading: strings.testConnectionBeforeSave()
            });
            return;
          }
          SettingsService.setProperty(
            "serverUrls",
            Object.fromEntries(
              Object.entries(formRef.current.getValues()).map(([host, url]) => [
                host,
                url.trim()
              ])
            ) as Record<HostId, string>
          );

          presentDialog({
            title: strings.serverUrlChanged(),
            paragraph: strings.restartAppToTakeEffect(),
            negativeText: strings.done()
          });
        }}
        title={strings.save()}
      />

      <Button
        disabled={isLoggedIn}
        type="error"
        width="100%"
        style={{ borderRadius: Radius.S, borderWidth: 0 }}
        title={strings.resetServerUrls()}
        onPress={async () => {
          SettingsService.setProperty("serverUrls", undefined);
          presentDialog({
            title: strings.serverUrlsReset(),
            paragraph: strings.restartAppToTakeEffect(),
            negativeText: strings.done()
          });
        }}
      />
    </View>
  );
}
