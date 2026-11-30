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

import { useState, type PropsWithChildren } from "react";
import { strings } from "@notesnook/intl";
import {
  clipboard,
  databaseHost,
  environment,
  lifecycle,
  shell
} from "@platform";
import { Button, Flex, Text } from "@notesnook/ui-kit";
import {
  ErrorBoundary as RErrorBoundary,
  type FallbackProps
} from "react-error-boundary";
import { Logo } from "../navigation-menu/logo";
import { ErrorText } from "../error-text";
import { ErrorFrame } from "./frame";
import { db } from "../../common/db";
import { useKeyStore } from "../../interfaces/key-store";
import { getDeviceInfo } from "../../utils/platform";

export type { FallbackProps };

export function ErrorBoundary(props: PropsWithChildren) {
  return (
    <RErrorBoundary
      FallbackComponent={ErrorComponent}
      onError={(error, info) => console.error(error, info.componentStack)}
    >
      {props.children}
    </RErrorBoundary>
  );
}

export function ErrorComponent({ error, resetErrorBoundary }: FallbackProps) {
  const help = getErrorHelp({ error, resetErrorBoundary });
  const [fixError, setFixError] = useState<Error | string>();

  return (
    <ErrorFrame>
      <Flex
        sx={{
          width: "100%",
          flexDirection: "column",
          alignItems: "center",
          py: 5
        }}
      >
        <Flex sx={{ width: ["95%", "50%"], flexDirection: "column" }}>
          <Logo size={60} />
          <Text
            variant="heading"
            sx={{
              borderBottom: "1px solid",
              borderBottomColor: "border",
              pb: 1
            }}
          >
            {strings.somethingWentWrong()}
          </Text>
          <ErrorText error={errorToError(error)} />
          {help ? (
            <>
              <Text variant="subtitle" sx={{ mt: 2 }}>
                {strings.whatWentWrong()}
              </Text>
              <Text variant="body">{help.explanation}</Text>
              <Text variant="subtitle" sx={{ mt: 1 }}>
                {strings.howToFix()}
              </Text>
              <Text variant="body">{help.action}</Text>
            </>
          ) : null}
          <ErrorText error={fixError} sx={{ mt: 1 }} />
          <Flex sx={{ flexDirection: "row", gap: 1 }}>
            {help ? (
              <Button
                variant="error"
                sx={{ alignSelf: "flex-start", px: 30, mt: 1 }}
                onClick={() =>
                  help.fix().catch((e) => {
                    console.error(e);
                    setFixError(errorToError(e));
                  })
                }
              >
                <Text>{strings.fixIt()}</Text>
              </Button>
            ) : (
              <Button
                variant="error"
                sx={{ alignSelf: "flex-start", px: 30, mt: 1 }}
                onClick={() =>
                  // the web page is reloaded; the native app draws its screens again
                  environment.platform === "web"
                    ? lifecycle.reload()
                    : resetErrorBoundary()
                }
              >
                <Text>{strings.reloadApp()}</Text>
              </Button>
            )}
            <Button
              variant="secondary"
              sx={{ alignSelf: "flex-start", px: 30, mt: 1 }}
              onClick={async () => {
                await clipboard.write({ "text/plain": errorToString(error) });
              }}
            >
              <Text>{strings.copy()}</Text>
            </Button>
            <Button
              variant="secondary"
              sx={{ alignSelf: "flex-start", px: 30, mt: 1 }}
              onClick={async () => {
                const body = encodeURIComponent(`${errorToString(error)}

---
Device information:

${getDeviceInfo()}`);
                shell.openUrl(`mailto:support@streetwriters.co?body=${body}`);
              }}
            >
              <Text>{strings.contactSupport()}</Text>
            </Button>
          </Flex>
        </Flex>
      </Flex>
    </ErrorFrame>
  );
}

function errorToError(error: unknown) {
  return error instanceof Error ? error : errorToString(error);
}

function getErrorHelp(props: FallbackProps) {
  const { error, resetErrorBoundary } = props;
  const errorText = errorToString(error);
  if (
    errorText.includes("file is not a database") ||
    errorText.includes("unsupported file format") ||
    errorText.includes("null function or function signature mismatch") ||
    errorText.includes("malformed database schema") ||
    /table ".+?" already exists/.test(errorText) ||
    errorText.includes("corrupted migrations:") ||
    errorText.includes(
      "Error while decrypting the ciphertext provided to safeStorage.decryptString"
    )
  ) {
    return {
      explanation: strings.databaseCorruptExplain(),
      action: strings.databaseCorruptFix(),
      fix: async () => {
        await resetDatabase();
        resetErrorBoundary();
      }
    };
  } else if (errorText.includes("Could not decrypt key.")) {
    return {
      explanation: strings.decryptKeyErrorExplain(),
      action: strings.decryptKeyErrorFix(),
      fix: async () => {
        await resetDatabase();
        resetErrorBoundary();
      }
    };
  } else if (errorText.includes("database disk image is malformed")) {
    return {
      explanation: strings.searchIndexCorrupt(),
      action: strings.searchIndexCorruptFix(),
      fix: async () => {
        await db.lookup.rebuild();
        resetErrorBoundary();
      }
    };
  }
}

function errorToString(error: unknown) {
  return error instanceof Error
    ? [error.message, error.stack || ""].join("\n")
    : typeof error === "string"
    ? error
    : JSON.stringify(error);
}

async function resetDatabase() {
  await useKeyStore.getState().clear();
  await databaseHost.delete();
}
