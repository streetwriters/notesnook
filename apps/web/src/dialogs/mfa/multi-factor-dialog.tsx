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

import { useState } from "react";
import Dialog from "../../components/dialog";
import {
  AuthenticatorOnNext,
  AuthenticatorTypeOnNext,
  FallbackStep,
  fallbackSteps,
  Step,
  StepButton,
  steps
} from "./steps";
import { Authenticator, OnNextFunction } from "./types";
import { AuthErrorText } from "../../components/error-text";
import { AuthenticatorType } from "@notesnook/core";
import { BaseDialogProps, DialogManager } from "../../common/dialog-manager";
import { strings } from "@notesnook/intl";
import { Box } from "@notesnook/ui";
import { useStore as useUserStore } from "../../stores/user-store";

type MultifactorDialogProps = BaseDialogProps<boolean> & {
  primaryMethod?: AuthenticatorType;
};

export const MultifactorDialog = DialogManager.register(
  function MultifactorDialog(props: MultifactorDialogProps) {
    const { onClose, primaryMethod } = props;
    const mfa = useUserStore((store) => store.user?.mfa);
    const chooseStep = () =>
      primaryMethod
        ? fallbackSteps.choose(primaryMethod, mfa?.secondaryMethod)
        : steps.choose(mfa?.primaryMethod);
    const [step, setStep] = useState<
      | Step<AuthenticatorOnNext>
      | Step<AuthenticatorTypeOnNext>
      | FallbackStep<OnNextFunction>
    >(chooseStep);
    const [error, setError] = useState<string>();

    if (!step) return null;

    const goBack = () => {
      setError(undefined);
      setStep(chooseStep());
    };
    const buttonAction = (button?: StepButton) =>
      button?.onClick?.({ onClose, goBack });
    return (
      <Dialog
        isOpen={true}
        title={step.title}
        description={step.description}
        size={step.size || "medium"}
        positiveButton={
          step.positiveButton
            ? step.positiveButton.onClick
              ? {
                  text: step.positiveButton.text,
                  onClick: () => buttonAction(step.positiveButton)
                }
              : { text: step.positiveButton.text, form: "2faForm" }
            : step.next
            ? {
                text: strings.continue(),
                form: "2faForm"
              }
            : null
        }
        negativeButton={
          step.negativeButton
            ? {
                text: step.negativeButton.text,
                onClick: () => buttonAction(step.negativeButton)
              }
            : step.cancellable
            ? {
                text: strings.cancel(),
                onClick: () => props.onClose(false)
              }
            : null
        }
      >
        <>
          {!step.hideSeparator && (
            <Box sx={{ height: "1px", bg: "separator" }} />
          )}
          {step.component && (
            <step.component
              onNext={(arg: AuthenticatorType | Authenticator) => {
                if (!step.next) return onClose(true);

                const nextStep =
                  step.next !== "recoveryCodes" && primaryMethod
                    ? fallbackSteps[step.next](
                        arg as AuthenticatorType & Authenticator,
                        primaryMethod
                      )
                    : steps[step.next](
                        arg as AuthenticatorType & Authenticator
                      );

                setStep(nextStep);
              }}
              onError={setError}
              onClose={onClose}
            />
          )}
          <AuthErrorText error={error} sx={{ mt: "spacing6" }} />
        </>
      </Dialog>
    );
  }
);
