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
import {
  ONLINE_JOURNALS_ENABLED,
  appoCodename,
  appoVersionLabel
} from "../common/appo-version";
import { Loading, Lock } from "../components/icons";
import { ErrorText } from "../components/error-text";
import Field from "../components/field";
import { startIdleDetection } from "../utils/idle-detection";
import { onPageVisibilityChanged } from "../utils/page-visibility";
import { WebAuthn } from "../utils/webauthn";
import { getDocumentTitle, setDocumentTitle } from "../utils/dom";
import {
  CredentialWithoutSecret,
  DEFAULT_LOCK_AFTER,
  useKeyStore
} from "../interfaces/key-store";
import { strings } from "@notesnook/intl";
import type { AppoSyncState } from "@notesnook/core";
import {
  authenticateOnlineAccess,
  discardOnlineAccess
} from "../common/online-access";
import { DialogManager } from "../common/dialog-manager";
import {
  checkFirstAccess,
  setStartSignIn,
  takeStartSignIn,
  requestLocalAccess
} from "../common/start-sign-in-state";

export const MIN_PASSPHRASE_LENGTH = 10;

export default function AppLock(props: PropsWithChildren<unknown>) {
  const credentials = useKeyStore((store) => store.activeCredentials());
  const needsSetup = credentials.length <= 0;
  const isLocked = useKeyStore((store) => store.isLocked);
  const _lockAfter = useKeyStore((store) => store.secrets.lockAfter);
  const lockAfter = usePromise(async () => {
    if (isLocked) return null;
    return (
      (await useKeyStore.getState().getValue("lockAfter")) ?? DEFAULT_LOCK_AFTER
    );
  }, [isLocked, _lockAfter]);

  const [localAccess, setLocalAccess] = useState(
    () => sessionStorage.getItem("appojournal.localSwitch") === "1"
  );
  const [error, setError] = useState<string>();
  const [isUnlocking, setIsUnlocking] = useState(false);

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

      requestLocalAccess();
      sessionStorage.removeItem("appojournal.localSwitch");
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
      document.title = `Appojournal 🔒`;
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

    // Older settings could hold -1 ("never"). The lock can no longer be
    // turned off, so treat that like "immediately".
    const minutes = Math.max(0, lockAfter.value);
    const relock = () => useKeyStore.getState().relock();

    // Always lock after a period of inactivity. "Immediately" (0) also
    // locks as soon as the tab is hidden, and falls back to the default
    // idle time while the tab is visible.
    const stopIdle = startIdleDetection(
      (minutes || DEFAULT_LOCK_AFTER) * 60 * 1000,
      relock
    );
    const stopVisibility =
      minutes === 0
        ? onPageVisibilityChanged((_, hidden) => {
            if (hidden) relock();
          })
        : undefined;

    return () => {
      stopIdle();
      stopVisibility?.();
    };
  }, [lockAfter, credentials]);

  useEffect(() => {
    if (isLocked) {
      DialogManager.closeAll();
    }
  }, [isLocked]);

  if (needsSetup) return <SetupPassphrase />;

  if (isLocked && !localAccess)
    return (
      <Flex
        sx={{
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          flexDirection: "column",
          overflowY: "auto",
          gap: 2,
          py: 3
        }}
      >
        <Lock size={80} sx={{ opacity: 0.2 }} />
        <StartSignIn credentials={credentials} />
        <Button variant="secondary" onClick={() => setLocalAccess(true)}>
          Altre opzioni
        </Button>
        <VersionInfo />
      </Flex>
    );

  if (isLocked)
    return (
      <Flex
        sx={{
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          flexDirection: "column",
          overflowY: "auto"
        }}
      >
        <Flex
          sx={{
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center"
          }}
        >
          <Lock size={100} sx={{ opacity: 0.2 }} />
          <Text
            data-test-id="unlock-note-title"
            variant="heading"
            mx={100}
            mt={25}
            sx={{ fontSize: 36, textAlign: "center" }}
          >
            Dati del dispositivo
          </Text>
        </Flex>
        <Text
          variant="body"
          mt={1}
          mb={4}
          sx={{
            textAlign: "center",
            fontSize: "title",
            color: "var(--paragraph-secondary)"
          }}
        >
          Apri o crea un quaderno locale usando la protezione di questo
          dispositivo.
        </Text>

        {isUnlocking ? (
          <Loading />
        ) : (
          <Flex
            sx={{
              alignSelf: "stretch",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 2
            }}
          >
            {credentials.map((credential) => {
              switch (credential.type) {
                case "password":
                  return (
                    <>
                      <Field
                        inputRef={passwordRef}
                        id="password"
                        name="password"
                        data-test-id="app-lock-password"
                        autoFocus
                        required
                        sx={{ width: ["95%", "95%", "25%"] }}
                        placeholder={strings.enterPassword()}
                        type="password"
                        onKeyUp={async (e) => {
                          if (e.key === "Enter")
                            await unlockWithPassword(credential);
                        }}
                      />
                      <Button
                        variant="accent"
                        disabled={isUnlocking}
                        sx={{ borderRadius: 100, px: 30 }}
                        onClick={() => unlockWithPassword(credential)}
                      >
                        {strings.continue()}
                      </Button>
                    </>
                  );
                case "securityKey":
                  return (
                    <Button
                      key={credential.id}
                      variant="secondary"
                      type="button"
                      onClick={async () => {
                        setError(undefined);
                        setIsUnlocking(true);
                        try {
                          const { encryptionKey } =
                            await WebAuthn.getEncryptionKey({
                              ...credential.config,
                              firstSalt: new Uint8Array(credential.config.firstSalt)
                            });
                          requestLocalAccess();
                          sessionStorage.removeItem("appojournal.localSwitch");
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
        )}
        {error && <ErrorText error={error} />}
        <Button
          variant="secondary"
          onClick={() => {
            setLocalAccess(false);
            setError(undefined);
          }}
        >
          Torna all’accesso online
        </Button>
        <VersionInfo />
      </Flex>
    );

  return <>{props.children}</>;
}

/**
 * Shown on first launch (and whenever no passphrase is set). The journal
 * cannot be opened until a passphrase protects the local encryption key, so
 * nothing on this device can be read without it.
 */
function SetupPassphrase() {
  const [mode, setMode] = useState<"new" | "signin" | "local">(
    ONLINE_JOURNALS_ENABLED ? "signin" : "new"
  );
  const [options, setOptions] = useState(false);
  return (
    <Flex
      sx={{
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
        flexDirection: "column",
        overflowY: "auto",
        gap: 2,
        py: 3
      }}
    >
      <Lock size={80} sx={{ opacity: 0.2 }} />
      <Flex
        sx={{
          gap: 1,
          p: 1,
          bg: "var(--background-secondary)",
          borderRadius: 100,
          mt: 2
        }}
      >
        {ONLINE_JOURNALS_ENABLED && (
          <Button
            id="start-signin"
            variant={mode === "signin" ? "accent" : "secondary"}
            sx={{ borderRadius: 100, px: 3 }}
            onClick={() => setMode("signin")}
          >
            Accedi
          </Button>
        )}
        <Button
          id="start-new"
          variant={mode === "new" ? "accent" : "secondary"}
          sx={{ borderRadius: 100, px: 3 }}
          onClick={() => setMode("new")}
        >
          {ONLINE_JOURNALS_ENABLED ? "Nuovo account" : "Crea quaderno locale"}
        </Button>
      </Flex>
      {mode === "signin" ? (
        <StartSignIn />
      ) : (
        <NewPassphrase local={mode === "local" || !ONLINE_JOURNALS_ENABLED} />
      )}
      {mode === "signin" && (
        <Button variant="secondary" onClick={() => setOptions(!options)}>
          Altre opzioni
        </Button>
      )}
      {options && mode === "signin" && (
        <Button variant="secondary" onClick={() => setMode("local")}>
          Crea quaderno locale
        </Button>
      )}
      <VersionInfo />
    </Flex>
  );
}

/** Makes this device's lock from a password. */
async function lockDeviceWith(password: string) {
  const { register, activate } = useKeyStore.getState();
  await register({
    type: "password",
    id: "password",
    salt: window.crypto.getRandomValues(new Uint8Array(16)),
    iterations: undefined,
    kdf: "argon2id"
  });
  await activate({ type: "password", id: "password", password });
}

/**
 * Sign in to an online account from the start screen. The online password
 * also locks this device. The admin's first access, with the temporary
 * password, asks for a new password right away.
 */
function StartSignIn({
  credentials
}: { credentials?: CredentialWithoutSecret[] } = {}) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [first, setFirst] = useState<{ email: string; setupToken: string }>();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const deviceRef = useRef<HTMLInputElement>(null);
  const authenticated = useRef<AppoSyncState>();
  const [deviceStep, setDeviceStep] = useState(false);
  const [adminSetup, setAdminSetup] = useState(false);
  useEffect(
    () => () => {
      if (authenticated.current)
        void discardOnlineAccess(authenticated.current.token);
    },
    []
  );
  const passwordCredential = credentials?.find((c) => c.type === "password");

  async function completeUnlock(
    secret: string | CryptoKey,
    credential: CredentialWithoutSecret
  ) {
    const session = authenticated.current;
    if (!session) return;
    authenticated.current = undefined;
    setStartSignIn({ kind: "authenticated", session });
    try {
      if (credential.type === "password" && typeof secret === "string")
        await useKeyStore
          .getState()
          .unlock({ ...credential, password: secret });
      else if (credential.type === "securityKey" && typeof secret !== "string")
        await useKeyStore.getState().unlock({ ...credential, key: secret });
      else throw Error("Credenziale del dispositivo non valida.");
    } catch (error) {
      takeStartSignIn();
      authenticated.current = session;
      throw error;
    }
  }

  const submit = async () => {
    setError(undefined);
    try {
      if (first) {
        const password = newRef.current?.value || "";
        if (password.length < MIN_PASSPHRASE_LENGTH)
          return setError(
            `Use at least ${MIN_PASSPHRASE_LENGTH} characters. A few random words work well.`
          );
        if (password !== confirmRef.current?.value)
          return setError("The passwords don't match.");
        setBusy(true);
        setStartSignIn({ kind: "first", password, ...first });
        await lockDeviceWith(password);
        return;
      }
      if (deviceStep) {
        if (!passwordCredential)
          throw Error("Usa la chiave di sicurezza del dispositivo.");
        const devicePassword = deviceRef.current?.value || "";
        if (!devicePassword)
          throw Error("Inserisci la passphrase del dispositivo.");
        setBusy(true);
        await completeUnlock(devicePassword, passwordCredential);
        return;
      }
      const email = (emailRef.current?.value || "").trim().toLowerCase();
      const password = passwordRef.current?.value || "";
      if (!email || !password) throw Error("Inserisci email e password.");
      setBusy(true);
      if (adminSetup && !credentials) {
        const setupToken = await checkFirstAccess(email, password);
        if (!setupToken) throw Error("Primo accesso amministratore non disponibile.");
        setFirst({ email, setupToken });
        setBusy(false);
        return;
      }
      const session = await authenticateOnlineAccess(email, password);
      authenticated.current = session;
      if (credentials) {
        if (
          passwordCredential &&
          (await useKeyStore
            .getState()
            .verifyCredential({ ...passwordCredential, password }))
        ) {
          await completeUnlock(password, passwordCredential);
          return;
        }
        setDeviceStep(true);
        setBusy(false);
        return;
      }
      authenticated.current = undefined;
      setStartSignIn({ kind: "authenticated", session });
      try {
        await lockDeviceWith(password);
      } catch (error) {
        takeStartSignIn();
        void discardOnlineAccess(session.token);
        throw error;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") submit();
  };

  return (
    <>
      <Text variant="heading" mt={2} sx={{ fontSize: 30, textAlign: "center" }}>
        {first
          ? "Scegli la nuova password"
          : deviceStep
          ? "Verifica il dispositivo"
          : adminSetup
          ? "Primo accesso amministratore"
          : "Accedi ad Appojournal"}
      </Text>
      <Text
        variant="body"
        mb={2}
        sx={{
          textAlign: "center",
          fontSize: "title",
          color: "var(--paragraph-secondary)",
          maxWidth: 520,
          px: 2
        }}
      >
        {first
          ? `Primo accesso per ${first.email}. Scegli una nuova password e conserva la chiave di recupero.`
          : deviceStep
          ? "Accesso online verificato. Inserisci la passphrase del dispositivo per aprire i dati già protetti."
          : adminSetup
          ? "Inserisci l’email amministratore e la password temporanea."
          : "Accedi ai tuoi quaderni online cifrati con email e password."}
      </Text>
      {busy ? (
        <Loading />
      ) : deviceStep ? (
        <>
          {passwordCredential && (
            <>
              <Field
                inputRef={deviceRef}
                id="device-passphrase"
                autoFocus
                required
                autoComplete="current-password"
                sx={{ width: ["95%", "95%", "25%"] }}
                placeholder="Passphrase del dispositivo"
                type="password"
                onKeyUp={onEnter}
              />
              <Button variant="accent" onClick={submit}>
                Continua
              </Button>
            </>
          )}
          {credentials
            ?.filter((c) => c.type === "securityKey")
            .map((c) => (
              <Button
                key={c.id}
                variant="secondary"
                onClick={async () => {
                  if (c.type !== "securityKey") return;
                  try {
                    setBusy(true);
                    const { encryptionKey } = await WebAuthn.getEncryptionKey({
                      ...c.config,
                      firstSalt: new Uint8Array(c.config.firstSalt)
                    });
                    await completeUnlock(encryptionKey, c);
                  } catch (e) {
                    setError((e as Error).message);
                    setBusy(false);
                  }
                }}
              >
                Usa chiave di sicurezza
              </Button>
            ))}
          <Button
            variant="secondary"
            onClick={() => {
              if (authenticated.current)
                void discardOnlineAccess(authenticated.current.token);
              authenticated.current = undefined;
              setDeviceStep(false);
              setError(undefined);
            }}
          >
            Torna all’accesso
          </Button>
        </>
      ) : first ? (
        <>
          <Field
            inputRef={newRef}
            id="start-new-password"
            autoFocus
            required
            autoComplete="new-password"
            sx={{ width: ["95%", "95%", "25%"] }}
            placeholder="New password"
            type="password"
          />
          <Field
            inputRef={confirmRef}
            id="start-confirm-password"
            required
            autoComplete="new-password"
            sx={{ width: ["95%", "95%", "25%"] }}
            placeholder="Repeat new password"
            type="password"
            onKeyUp={onEnter}
          />
          <Button
            variant="accent"
            id="start-signin-submit"
            sx={{ borderRadius: 100, px: 30 }}
            onClick={submit}
          >
            Save password and continue
          </Button>
        </>
      ) : (
        <>
          <Field
            inputRef={emailRef}
            id="start-email"
            autoFocus
            required
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            sx={{ width: ["95%", "95%", "25%"] }}
            placeholder="Email"
          />
          <Field
            inputRef={passwordRef}
            id="start-password"
            required
            autoComplete="current-password"
            sx={{ width: ["95%", "95%", "25%"] }}
            placeholder="Password"
            type="password"
            onKeyUp={onEnter}
          />
          <Button
            variant="accent"
            id="start-signin-submit"
            sx={{ borderRadius: 100, px: 30 }}
            onClick={submit}
          >
            {adminSetup ? "Verifica primo accesso" : "Accedi"}
          </Button>
          {!adminSetup && (
            <Button
              variant="secondary"
              onClick={() => {
                const email = emailRef.current?.value.trim().toLowerCase();
                window.location.assign(
                  "/hq?recupera=1" + (email ? "#email=" + encodeURIComponent(email) : "")
                );
              }}
            >
              Password dimenticata?
            </Button>
          )}
          {!credentials && (
            <Button
              variant="secondary"
              onClick={() => {
                setAdminSetup(!adminSetup);
                setError(undefined);
              }}
            >
              {adminSetup ? "Torna all’accesso" : "Primo accesso amministratore"}
            </Button>
          )}
        </>
      )}
      {error && <ErrorText error={error} />}
    </>
  );
}

function NewPassphrase({ local = false }: { local?: boolean } = {}) {
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const save = useCallback(async () => {
    setError(undefined);
    const password = passwordRef.current?.value || "";
    const confirm = confirmRef.current?.value || "";
    if (password.length < MIN_PASSPHRASE_LENGTH)
      return setError(
        `Use at least ${MIN_PASSPHRASE_LENGTH} characters. A few random words work well.`
      );
    if (password !== confirm) return setError("The passphrases don't match.");

    setIsSaving(true);
    try {
      if (local) requestLocalAccess();
      await lockDeviceWith(password);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsSaving(false);
    }
  }, [local]);

  return (
    <>
      <Text
        data-test-id="setup-passphrase-title"
        variant="heading"
        mt={2}
        sx={{ fontSize: 30, textAlign: "center" }}
      >
        Choose a passphrase
      </Text>
      <Text
        variant="body"
        mb={3}
        sx={{
          textAlign: "center",
          fontSize: "title",
          color: "var(--paragraph-secondary)",
          maxWidth: 520,
          px: 2
        }}
      >
        Your journal is encrypted on this device with this passphrase. Nobody
        can open it without the passphrase, and it cannot be recovered if you
        forget it.
      </Text>
      {isSaving ? (
        <Loading />
      ) : (
        <>
          <Field
            inputRef={passwordRef}
            id="new-passphrase"
            name="new-passphrase"
            data-test-id="setup-passphrase"
            autoFocus
            required
            autoComplete="new-password"
            sx={{ width: ["95%", "95%", "25%"] }}
            placeholder="Passphrase"
            type="password"
          />
          <Field
            inputRef={confirmRef}
            id="confirm-passphrase"
            name="confirm-passphrase"
            data-test-id="setup-passphrase-confirm"
            required
            autoComplete="new-password"
            sx={{ width: ["95%", "95%", "25%"] }}
            placeholder="Repeat passphrase"
            type="password"
            onKeyUp={async (e) => {
              if (e.key === "Enter") await save();
            }}
          />
          <Button
            variant="accent"
            data-test-id="setup-passphrase-submit"
            sx={{ borderRadius: 100, px: 30 }}
            onClick={save}
          >
            Lock my journal
          </Button>
        </>
      )}
      {error && <ErrorText error={error} />}
    </>
  );
}

/**
 * Version and APPO code name, so the right build can be checked before
 * unlocking.
 */
function VersionInfo() {
  const codename = appoCodename();
  return (
    <Flex
      data-test-id="lock-version"
      sx={{
        flexDirection: "column",
        alignItems: "center",
        mt: 4,
        mb: 2,
        px: 2,
        textAlign: "center",
        color: "var(--paragraph-secondary)"
      }}
    >
      <Text variant="body" sx={{ fontSize: "body", fontWeight: "bold" }}>
        Appojournal {appoVersionLabel()}
      </Text>
      {codename && (
        <Text variant="body" sx={{ fontSize: "body", fontStyle: "italic" }}>
          «{codename}»
        </Text>
      )}
    </Flex>
  );
}
