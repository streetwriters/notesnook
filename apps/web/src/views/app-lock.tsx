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

import {
  PropsWithChildren,
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";
import { isFeatureAvailable, usePromise } from "@notesnook/common";
// import { KeyChain } from "../interfaces/key-store";
import { Flex, Text } from "@theme-ui/components";
import { Button } from "@notesnook/ui";
import { Loading } from "../components/icons";
import { AuthErrorText } from "../components/error-text";
import Field from "../components/field";
import { startIdleDetection } from "../utils/idle-detection";
import { onPageVisibilityChanged } from "../utils/page-visibility";
import { WebAuthn } from "../utils/webauthn";
import { getDocumentTitle, setDocumentTitle } from "../utils/dom";
import { CredentialWithoutSecret, useKeyStore } from "../interfaces/key-store";
import { strings } from "@notesnook/intl";
import { DialogManager } from "../common/dialog-manager";
import { setSplashVisible } from "../common/splash";
import UnlockNoteIllustration from "../assets/unlock-note.svg?react";

export default function AppLock(props: PropsWithChildren<unknown>) {
  const credentials = useKeyStore((store) => store.activeCredentials());
  const isLocked = useKeyStore((store) => store.isLocked);
  const _lockAfter = useKeyStore((store) => store.secrets.lockAfter);
  const lockAfter = usePromise(async () => {
    if (isLocked) return null;
    return (await useKeyStore.getState().getValue("lockAfter")) || 0;
  }, [isLocked, _lockAfter]);

  const [error, setError] = useState<string>();
  const [isUnlocking, setIsUnlocking] = useState(false);

  const passwordCredential = credentials.find((c) => c.type === "password");
  const securityKeys = credentials.filter((c) => c.type === "securityKey");

  const passwordRef = useRef<HTMLInputElement>(null);
  const windowTitle = useRef(getDocumentTitle());

  const unlockWithPassword = useCallback(
    async (credential: CredentialWithoutSecret) => {
      if (credential.type !== "password") return;

      setError(undefined);
      setIsUnlocking(true);

      const password = passwordRef.current?.value;
      if (!password || typeof password !== "string") {
        setIsUnlocking(false);
        setError(strings.passwordIsRequired());
        return;
      }

      await useKeyStore
        .getState()
        .unlock({ ...credential, password })
        .catch((e) => {
          setError(
            typeof e === "string"
              ? e
              : "message" in e && typeof e.message === "string"
              ? e.message === "ciphertext cannot be decrypted using that key" ||
                e.message === "Could not unwrap key." ||
                e.message === strings.couldNotUnwrapKey() ||
                e.message === strings.passwordIncorrect() ||
                e.message === "Wrong password."
                ? strings.wrongPassword()
                : e.message || strings.wrongPassword()
              : JSON.stringify(e)
          );
        })
        .finally(() => {
          setIsUnlocking(false);
        });
    },
    []
  );

  useEffect(() => {
    if (isLocked) {
      windowTitle.current = getDocumentTitle();
      // ../common/dialog-controller  closeOpenedDialog();
      document.title = `Notesnook 🔒`;
    } else {
      setDocumentTitle(windowTitle.current);
    }
  }, [isLocked]);

  useEffect(() => {
    if (
      lockAfter.status !== "fulfilled" ||
      lockAfter.value === null ||
      credentials.length <= 0
    )
      return;

    if (lockAfter.value > 0) {
      const stop = startIdleDetection(lockAfter.value * 60 * 1000, () =>
        useKeyStore.getState().relock()
      );
      return () => stop();
    } else if (lockAfter.value === 0) {
      const stop = onPageVisibilityChanged((_, hidden) => {
        if (hidden) useKeyStore.getState().relock();
      });

      return () => stop();
    }
  }, [lockAfter, credentials]);

  useEffect(() => {
    if (isLocked) {
      DialogManager.closeAll();
    }
  }, [isLocked]);

  useEffect(() => {
    setSplashVisible(!isLocked);
  }, [isLocked]);

  if (isLocked)
    return (
      <Flex
        sx={{
          alignItems: "center",
          height: "100%",
          flexDirection: "column",
          overflowY: "auto",
          p: "spacing7"
        }}
      >
        <Flex
          sx={{
            flexDirection: "column",
            alignItems: "center",
            flexShrink: 0,
            my: "auto",
            gap: "spacing9",
            width: 333,
            maxWidth: "100%"
          }}
        >
          <UnlockNoteIllustration
            width={210}
            height={210}
            style={{ flexShrink: 0 }}
          />
          <Flex
            sx={{
              flexDirection: "column",
              alignItems: "center",
              gap: "spacing7",
              width: "100%"
            }}
          >
            <Flex
              sx={{
                flexDirection: "column",
                alignItems: "center",
                gap: "spacing3"
              }}
            >
              <Text
                data-test-id="unlock-note-title"
                variant="heading"
                sx={{
                  fontSize: "title",
                  fontWeight: 600,
                  textAlign: "center"
                }}
              >
                {strings.unlockNotes()}
              </Text>
              <Text
                variant="body"
                sx={{ fontSize: "body", textAlign: "center" }}
              >
                {strings.verifyItsYou()}
              </Text>
            </Flex>
            {passwordCredential ? (
              <Field
                inputRef={passwordRef}
                id="password"
                name="password"
                data-test-id="app-lock-password"
                autoFocus
                required
                label={strings.password()}
                placeholder={strings.enterYourPassword()}
                type="password"
                error={error}
                readOnly={isUnlocking}
                sx={{ width: "100%", gap: "spacing3" }}
                styles={{ input: { height: 40, px: "spacing5" } }}
                onKeyUp={async (e) => {
                  if (e.key === "Enter" && !isUnlocking)
                    await unlockWithPassword(passwordCredential);
                }}
              />
            ) : (
              <AuthErrorText error={error} />
            )}
          </Flex>
          <Flex
            sx={{ flexDirection: "column", gap: "spacing4", width: "100%" }}
          >
            {passwordCredential && (
              <Button
                variant="new_accent"
                disabled={isUnlocking}
                sx={{
                  width: "100%",
                  gap: "spacing3",
                  ":disabled": { opacity: 1 }
                }}
                onClick={() => unlockWithPassword(passwordCredential)}
              >
                {isUnlocking && <Loading size={16} color="currentColor" />}
                {strings.continue()}
              </Button>
            )}
            {securityKeys.map((credential) => (
              <Button
                key={credential.id}
                variant="new_bordered"
                type="button"
                disabled={isUnlocking}
                sx={{ width: "100%" }}
                onClick={async () => {
                  if (credential.type !== "securityKey") return;
                  setError(undefined);
                  setIsUnlocking(true);
                  try {
                    const { encryptionKey } = await WebAuthn.getEncryptionKey(
                      credential.config
                    );
                    await useKeyStore
                      .getState()
                      .unlock({ ...credential, key: encryptionKey });
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setIsUnlocking(false);
                  }
                }}
              >
                {strings.unlockWithSecurityKey()}
              </Button>
            ))}
          </Flex>
        </Flex>
      </Flex>
    );

  return <>{props.children}</>;
}
