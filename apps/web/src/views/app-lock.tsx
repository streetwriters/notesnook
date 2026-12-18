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
import { Button, Flex, Text } from "@theme-ui/components";
import { Loading } from "../components/icons";
import { AuthErrorText } from "../components/error-text";
import UnlockNoteIllustration from "../assets/unlock-note.svg?react";
import Field from "../components/field";
import { startIdleDetection } from "../utils/idle-detection";
import { onPageVisibilityChanged } from "../utils/page-visibility";
import { WebAuthn } from "../utils/webauthn";
import { getDocumentTitle, setDocumentTitle } from "../utils/dom";
import { CredentialWithoutSecret, useKeyStore } from "../interfaces/key-store";
import { strings } from "@notesnook/intl";
import { DialogManager } from "../common/dialog-manager";
import { setSplashVisible } from "../common/splash";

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

  const passwordRef = useRef<HTMLInputElement>(null);
  const passwordCredential = credentials.find(
    (credential) => credential.type === "password"
  );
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
          height: "100%",
          flexDirection: "column",
          overflowY: "auto",
          px: "spacing7",
          pb: "120px"
        }}
      >
        <Flex
          sx={{
            m: "auto",
            py: "spacing7",
            flexDirection: "column",
            alignItems: "center",
            gap: "spacing9",
            width: "333px",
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
                gap: "spacing4"
              }}
            >
              <Text
                data-test-id="unlock-note-title"
                variant="heading"
                sx={{
                  fontSize: "3xl",
                  fontWeight: 600,
                  lineHeight: 1,
                  color: "heading",
                  textAlign: "center",
                  wordBreak: "break-word"
                }}
              >
                {strings.unlockNotes()}
              </Text>
              <Text
                variant="body"
                sx={{
                  maxWidth: "100%",
                  textAlign: "center",
                  fontSize: "lg",
                  lineHeight: 1.2,
                  color: "paragraph"
                }}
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
                label={strings.enterPassword()}
                placeholder={strings.enterYourPassword()}
                type="password"
                error={error}
                sx={{ width: "100%" }}
                styles={{
                  label: { lineHeight: 1 },
                  input: {
                    height: "45px",
                    px: "spacing4",
                    py: "spacing6",
                    fontSize: "sm",
                    color: "paragraph"
                  }
                }}
                onKeyUp={async (e) => {
                  if (e.key === "Enter")
                    await unlockWithPassword(passwordCredential);
                }}
              />
            ) : (
              <AuthErrorText error={error} />
            )}
          </Flex>
          <Flex
            sx={{
              flexDirection: "column",
              gap: "spacing4",
              width: "100%"
            }}
          >
            {credentials.map((credential) => {
              switch (credential.type) {
                case "password":
                  return (
                    <Button
                      key={credential.id}
                      variant="new_accent"
                      disabled={isUnlocking}
                      sx={{
                        width: "100%",
                        px: "spacing4",
                        py: "spacing5",
                        gap: "spacing4",
                        ":disabled": { opacity: 1 }
                      }}
                      onClick={() => unlockWithPassword(credential)}
                    >
                      {isUnlocking && (
                        <Loading size={15} color="currentColor" />
                      )}
                      {strings.continue()}
                    </Button>
                  );
                case "securityKey":
                  return (
                    <Button
                      key={credential.id}
                      variant="new_secondary"
                      type="button"
                      disabled={isUnlocking}
                      sx={{ width: "100%", px: "spacing4", py: "spacing5" }}
                      onClick={async () => {
                        setError(undefined);
                        setIsUnlocking(true);
                        try {
                          const { encryptionKey } =
                            await WebAuthn.getEncryptionKey(credential.config);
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
                  );
              }
            })}
          </Flex>
        </Flex>
      </Flex>
    );

  return <>{props.children}</>;
}
