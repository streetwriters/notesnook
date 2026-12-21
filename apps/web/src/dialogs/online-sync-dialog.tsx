/*
This file is part of Appojournal, a fork of the Notesnook project
(https://notesnook.com/).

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

import { useEffect, useState } from "react";
import { Box, Button, Checkbox, Flex, Label, Text } from "@theme-ui/components";
import Dialog from "../components/dialog";
import Field from "../components/field";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { db } from "../common/db";
import { checkFirstAccess } from "../common/start-sign-in-state";
import { writeToClipboard } from "../utils/clipboard";
import { showToast } from "../utils/toast";

export type OnlineSyncMode = "signup" | "login" | "recover";

type OnlineSyncDialogProps = BaseDialogProps<OnlineSyncMode | false> & {
  mode: OnlineSyncMode;
  /** Fills in the e-mail. */
  email?: string;
  /** Shown at the start (e.g. why the sign-in from the start screen failed). */
  initialError?: string;
  /** The admin's first access: create the account at once with this. */
  firstAccess?: { email: string; password: string; setupToken: string };
  /** Gets the password that worked. */
  onPassword?: (password: string) => void;
};

const MIN_PASSWORD = 10;

const TEXT: Record<
  OnlineSyncMode,
  { title: string; description: string; submit: string }
> = {
  signup: {
    title: "Create an online account",
    description:
      "Your journal is encrypted on this device before it is uploaded. The server never sees your password or your notes. Your email address is your account name; it is not used to reset the password. If you lose both your password and your recovery key, nobody can get your online journal back.",
    submit: "Create account"
  },
  login: {
    title: "Sign in",
    description:
      "Accedi per aprire il tuo quaderno online cifrato. I quaderni locali restano disponibili separatamente.",
    submit: "Sign in"
  },
  recover: {
    title: "Reset password with recovery key",
    description:
      "Enter the recovery key you saved when you created the account, and choose a new password. Your other devices will be signed out.",
    submit: "Reset password"
  }
};

export const OnlineSyncDialog = DialogManager.register(
  function OnlineSyncDialog(props: OnlineSyncDialogProps) {
    const { onClose } = props;
    const [mode, setMode] = useState<OnlineSyncMode>(props.mode);
    const [error, setError] = useState<string | undefined>(props.initialError);
    const [loading, setLoading] = useState(!!props.firstAccess);
    const [recoveryKey, setRecoveryKey] = useState<string>();
    const [pending, setPending] = useState(false);
    const [saved, setSaved] = useState(false);
    /** The address a verification code was sent to (sign-up only). */
    const [codeSentTo, setCodeSentTo] = useState<string>();
    /** The admin's first access, found when signing in failed. */
    const [firstAccess, setFirstAccess] = useState(props.firstAccess);
    const text = TEXT[mode];

    useEffect(() => {
      const first = props.firstAccess;
      if (!first) return;
      db.appoSync
        .signup(first.email, first.password, undefined, first.setupToken, false)
        .then((result) => setRecoveryKey(result.recoveryKey))
        .catch((err) => {
          setError(err instanceof Error ? err.message : String(err));
          setLoading(false);
        });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    if (recoveryKey) {
      return (
        <Dialog
          testId="recovery-key-dialog"
          isOpen={true}
          title={
            pending ? "In attesa di approvazione" : "Save your recovery key"
          }
          description={
            pending
              ? "Salva ora la chiave di recupero. Potrai accedere con email e password dopo l’approvazione dell’amministratore."
              : "This is the only way back into your online journal if you forget your password. It is shown only now. Write it down or store it in a password manager, away from this device."
          }
          positiveButton={{
            text: "Done",
            disabled: !saved,
            onClick: () => onClose(pending ? false : mode)
          }}
        >
          <Text
            data-test-id="recovery-key"
            sx={{
              fontFamily: "monospace",
              fontSize: "title",
              bg: "background-secondary",
              p: 2,
              borderRadius: "default",
              wordBreak: "break-all",
              userSelect: "all"
            }}
          >
            {recoveryKey}
          </Text>
          <Flex sx={{ gap: 1, mt: 2 }}>
            <Button
              variant="secondary"
              onClick={async () => {
                await writeToClipboard({ "text/plain": recoveryKey });
                showToast("success", "Recovery key copied");
              }}
            >
              Copy
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                const blob = new Blob(
                  [
                    `Appojournal recovery key\n\n${recoveryKey}\n\nKeep this file somewhere safe, not on the same device.\n`
                  ],
                  { type: "text/plain" }
                );
                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                a.download = "appojournal-recovery-key.txt";
                a.click();
                URL.revokeObjectURL(a.href);
              }}
            >
              Download
            </Button>
          </Flex>
          <Label
            mt={2}
            sx={{ alignItems: "center", fontSize: "body", color: "paragraph" }}
          >
            <Checkbox
              id="recovery-key-saved"
              checked={saved}
              onChange={(e) => setSaved(e.currentTarget.checked)}
              sx={{ mr: "small", width: 18, height: 18 }}
            />
            I saved my recovery key
          </Label>
        </Dialog>
      );
    }

    return (
      <Dialog
        testId="online-sync-dialog"
        isOpen={true}
        title={text.title}
        description={text.description}
        onClose={() => onClose(false)}
        positiveButton={{
          form: "onlineSyncForm",
          type: "submit",
          text: mode === "signup" && !codeSentTo ? "Continue" : text.submit,
          loading,
          disabled: loading
        }}
        negativeButton={{ text: "Cancel", onClick: () => onClose(false) }}
      >
        <Box
          id="onlineSyncForm"
          as="form"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(undefined);
            const form = new FormData(e.target as HTMLFormElement);
            const get = (k: string) => (form.get(k) || "").toString();
            const username = get("username");
            const password = get("password");
            try {
              if (mode !== "login") {
                if (password.length < MIN_PASSWORD)
                  throw new Error(
                    `Use at least ${MIN_PASSWORD} characters for the password.`
                  );
                if (password !== get("confirmPassword"))
                  throw new Error("The passwords do not match.");
              }
              setLoading(true);
              if (mode === "signup") {
                const email = username.trim().toLowerCase();
                if (firstAccess && firstAccess.email === email) {
                  const result = await db.appoSync.signup(
                    email,
                    password,
                    undefined,
                    firstAccess.setupToken,
                    false
                  );
                  props.onPassword?.(password);
                  setRecoveryKey(result.recoveryKey);
                  setLoading(false);
                  return;
                }
                if (codeSentTo !== email) {
                  // First step: send a code to prove the address is theirs.
                  if (await db.appoSync.sendEmailCode(email)) {
                    setCodeSentTo(email);
                    setLoading(false);
                    return;
                  }
                }
                const result = await db.appoSync.signup(
                  username,
                  password,
                  codeSentTo === email ? get("emailCode") : undefined,
                  undefined,
                  false
                );
                setPending(result.pending);
                setRecoveryKey(result.recoveryKey);
                setLoading(false);
                return;
              }
              if (mode === "login")
                await db.appoSync.login(username, password, false);
              else
                await db.appoSync.recover(
                  username,
                  get("recoveryKey"),
                  password,
                  false
                );
              props.onPassword?.(password);
              onClose(mode);
            } catch (err) {
              // The admin's temporary password: the account is made now,
              // with a new password.
              const setupToken =
                mode === "login"
                  ? await checkFirstAccess(username, password)
                  : undefined;
              if (setupToken) {
                setFirstAccess({
                  email: username.trim().toLowerCase(),
                  password: "",
                  setupToken
                });
                setMode("signup");
                setError(
                  "First access: the temporary password can't be kept. Choose your own password."
                );
                setLoading(false);
                return;
              }
              setError(err instanceof Error ? err.message : String(err));
              setLoading(false);
            }
          }}
        >
          <Field
            id="username"
            name="username"
            defaultValue={props.email}
            label="Email"
            type={mode === "signup" ? "email" : "text"}
            autoFocus
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            onChange={() => setCodeSentTo(undefined)}
            helpText={
              mode === "signup"
                ? "Usa la tua email. L’amministratore dovrà approvare il tuo account online."
                : "The email address of your account (older accounts: the username)."
            }
          />
          {mode === "recover" && (
            <Field
              id="recoveryKey"
              name="recoveryKey"
              label="Recovery key"
              required
              autoComplete="off"
              spellCheck={false}
              sx={{ mt: 1 }}
            />
          )}
          <Field
            key={`password-${mode}`}
            id="password"
            name="password"
            type="password"
            label={mode === "login" ? "Password" : "New password"}
            required
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            sx={{ mt: 1 }}
          />
          {mode !== "login" && (
            <Field
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              label="Confirm password"
              required
              autoComplete="new-password"
              sx={{ mt: 1 }}
            />
          )}
          {mode === "signup" && codeSentTo && (
            <Field
              id="emailCode"
              name="emailCode"
              label="Code from the email"
              required
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6 digits"
              helpText={`We sent a 6-digit code to ${codeSentTo}. It expires in 15 minutes. Not there? Check spam, or change the address to get a new one.`}
              sx={{ mt: 1 }}
            />
          )}
          {error && (
            <Text mt={1} variant="error" data-test-id="online-sync-error">
              {error}
            </Text>
          )}
          <Flex sx={{ gap: 2, mt: 2, flexWrap: "wrap" }}>
            {mode !== "login" && (
              <Button
                variant="anchor"
                type="button"
                onClick={() => setMode("login")}
              >
                I already have an account
              </Button>
            )}
            {mode !== "signup" && (
              <Button
                variant="anchor"
                type="button"
                onClick={() => setMode("signup")}
              >
                Create an account
              </Button>
            )}
            {mode === "login" && (
              <Button
                variant="anchor"
                type="button"
                onClick={() => setMode("recover")}
              >
                Forgot password?
              </Button>
            )}
          </Flex>
        </Box>
      </Dialog>
    );
  }
);

export function showOnlineSyncDialog(
  mode: OnlineSyncMode,
  options: Omit<OnlineSyncDialogProps, "mode" | "onClose"> = {}
) {
  return OnlineSyncDialog.show({ mode, ...options });
}
