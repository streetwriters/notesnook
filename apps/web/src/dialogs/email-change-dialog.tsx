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

import { Flex, Text } from "@theme-ui/components";
import { useCallback, useRef, useState } from "react";
import { db } from "../common/db";
import Field from "../components/field";
import { CodeField } from "../components/field/code-field";
import Dialog from "../components/dialog";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { strings } from "@notesnook/intl";
import { useStore as useUserStore } from "../stores/user-store";

type EmailChangeState = {
  newEmail: string;
  password: string;
};
export type EmailChangeDialogProps = BaseDialogProps<boolean>;
export const EmailChangeDialog = DialogManager.register(
  function EmailChangeDialog(props: EmailChangeDialogProps) {
    const [error, setError] = useState<string>();
    const [isLoading, setIsLoading] = useState(false);
    const [emailChangeState, setEmailChangeState] =
      useState<EmailChangeState>();

    const emailRef = useRef<HTMLInputElement>(null);
    const passwordRef = useRef<HTMLInputElement>(null);
    const codeRef = useRef<HTMLInputElement>(null);

    const sendCode = useCallback(async (emailChangeState: EmailChangeState) => {
      try {
        await db.user.sendVerificationEmail(emailChangeState.newEmail);
        return true;
      } catch (e) {
        const error = e as Error;
        setError(error.message);
        return false;
      }
    }, []);

    return (
      <Dialog
        isOpen={true}
        title={strings.changeEmail()}
        description={strings.changeEmailDesc()}
        onClose={() => props.onClose(false)}
        positiveButton={{
          text: strings.next(),
          disabled: isLoading,
          loading: isLoading,
          form: "changeEmailForm"
        }}
        negativeButton={{
          text: strings.cancel(),
          onClick: () => props.onClose(false)
        }}
      >
        <Flex
          id="changeEmailForm"
          as="form"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              setIsLoading(true);
              setError(undefined);

              const formData = new FormData(e.target as HTMLFormElement);
              const { password, newEmail, code } = Object.fromEntries(
                formData.entries() as IterableIterator<[string, string]>
              );

              if (emailChangeState) {
                if (!code || code.length < 6) {
                  setError(strings.enterSixDigitCode());
                  return;
                }

                await db.user.changeEmail(
                  emailChangeState.newEmail,
                  emailChangeState.password,
                  code
                );
                await useUserStore.getState().refreshUser();
                props.onClose(true);
                return;
              }

              if (!newEmail.trim() || !password.trim()) return;

              if (!password || !(await db.user.verifyPassword(password))) {
                setError(strings.passwordIncorrect());
                return;
              }

              await db.user.sendVerificationEmail(newEmail);
              setEmailChangeState({ newEmail, password });
            } catch (e) {
              if (e instanceof Error) setError(e.message);
            } finally {
              setIsLoading(false);
            }
          }}
          sx={{
            flexDirection: "column",
            gap: "spacing7",
            pt: "spacing7",
            mb: "spacing7"
          }}
        >
          {emailChangeState ? (
            <CodeField
              timerId="email_change_code"
              sendLabel={strings.resendCode()}
              codeSent
              ref={codeRef}
              id="code"
              name="code"
              label={strings.sixDigitCode()}
              description={strings.enterSixDigitCode()}
              type="text"
              required
              onSend={() => sendCode(emailChangeState)}
            />
          ) : (
            <>
              <Field
                ref={emailRef}
                id="newEmail"
                name="newEmail"
                label={strings.newEmail()}
                type="email"
                required
              />
              <Field
                ref={passwordRef}
                id="password"
                name="password"
                label={strings.accountPassword()}
                type="password"
                required
              />
              <Text variant="subBody" sx={{ fontSize: "xs" }}>
                {strings.changeEmailNotice()}
              </Text>
            </>
          )}
          {error && <Text variant="error">{error}</Text>}
        </Flex>
      </Dialog>
    );
  }
);
