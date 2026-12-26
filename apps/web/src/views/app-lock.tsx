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
import { usePromise } from "@notesnook/common";
// import { KeyChain } from "../interfaces/key-store";
import { Flex, Text } from "@theme-ui/components";
import { Button } from "@notesnook/ui";
import { Loading } from "../components/icons";
import { ErrorText } from "../components/error-text";
import Field from "../components/field";
import { startIdleDetection } from "../utils/idle-detection";
import { onPageVisibilityChanged } from "../utils/page-visibility";
import { WebAuthn } from "../utils/webauthn";
import { getDocumentTitle, setDocumentTitle } from "../utils/dom";
import { CredentialWithoutSecret, useKeyStore } from "../interfaces/key-store";
import { strings } from "@notesnook/intl";
import { DialogManager } from "../common/dialog-manager";
import UnlockNoteIllustration from "../assets/unlock-note.svg?react";

const WRONG_PASSWORD = "Wrong password. Please try again.";

export default function AppLock(props: PropsWithChildren<unknown>) {
  const credentials = useKeyStore((store) => store.activeCredentials());
  const isLocked = useKeyStore((store) => store.isLocked);
  const _lockAfter = useKeyStore((store) => store.secrets.lockAfter);
  const lockAfter = usePromise(async () => {
    if (isLocked) return null;
    return (await useKeyStore.getState().getValue("lockAfter")) || 0;
  }, [isLocked, _lockAfter]);

  const [error, setError] = useState<string>();
  const [securityKeyError, setSecurityKeyError] = useState<string>();
  const [unlockingWith, setUnlockingWith] =
    useState<CredentialWithoutSecret["type"]>();

  const passwordRef = useRef<HTMLInputElement>(null);
  const windowTitle = useRef(getDocumentTitle());

  const unlockWithPassword = useCallback(
    async (credential: CredentialWithoutSecret) => {
      if (credential.type !== "password") return;

      setError(undefined);
      setSecurityKeyError(undefined);
      setUnlockingWith("password");

      const password = passwordRef.current?.value;
      if (!password || typeof password !== "string") {
        setUnlockingWith(undefined);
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
                ? WRONG_PASSWORD
                : e.message || WRONG_PASSWORD
              : JSON.stringify(e)
          );
        })
        .finally(() => {
          setUnlockingWith(undefined);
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

  if (isLocked) {
    const passwordCredential = credentials.find((c) => c.type === "password");
    const isUnlocking = !!unlockingWith;

    return (
      <Flex sx={{ height: "100%", overflowY: "auto", p: "spacing7" }}>
        <Flex
          sx={{
            flexDirection: "column",
            alignItems: "center",
            gap: "spacing9",
            width: "333px",
            maxWidth: "100%",
            m: "auto"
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
                  color: "heading",
                  textAlign: "center"
                }}
              >
                {strings.unlockNotes()}
              </Text>
              <Text
                variant="body"
                sx={{
                  textAlign: "center",
                  fontSize: "body",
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
                label={strings.password()}
                placeholder={strings.enterYourPassword()}
                type="password"
                error={error}
                sx={{ width: "100%" }}
                onKeyUp={async (e) => {
                  if (e.key === "Enter") {
                    if (!isUnlocking)
                      await unlockWithPassword(passwordCredential);
                  } else if (error) {
                    setError(undefined);
                  }
                }}
              />
            ) : null}
          </Flex>
          <Flex
            sx={{ flexDirection: "column", gap: "spacing3", width: "100%" }}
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
                        ...(unlockingWith === "password"
                          ? { ":disabled": { opacity: 1 } }
                          : {})
                      }}
                      onClick={() => unlockWithPassword(credential)}
                    >
                      {unlockingWith === "password" ? (
                        <Loading color="accentForeground" size={16} />
                      ) : null}
                      {strings.continue()}
                    </Button>
                  );
                case "securityKey":
                  return (
                    <Button
                      variant="new_tertiary"
                      key={credential.id}
                      type="button"
                      disabled={isUnlocking}
                      sx={{ width: "100%" }}
                      onClick={async () => {
                        setError(undefined);
                        setSecurityKeyError(undefined);
                        setUnlockingWith("securityKey");
                        try {
                          const { encryptionKey } =
                            await WebAuthn.getEncryptionKey(credential.config);
                          await useKeyStore
                            .getState()
                            .unlock({ ...credential, key: encryptionKey });
                        } catch (e) {
                          setSecurityKeyError((e as Error).message);
                        } finally {
                          setUnlockingWith(undefined);
                        }
                      }}
                    >
                      {unlockingWith === "securityKey" ? (
                        <Loading size={16} />
                      ) : null}
                      {strings.unlockWithSecurityKey()}
                    </Button>
                  );
              }
            })}
            <ErrorText error={securityKeyError} />
          </Flex>
        </Flex>
      </Flex>
    );
  }

  return <>{props.children}</>;
}
