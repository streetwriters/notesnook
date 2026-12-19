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

import { Checkbox, Flex, Label, Text, Box } from "@theme-ui/components";
import { ButtonProps } from "@notesnook/ui";
import { ReactNode, useRef } from "react";
import { mdToHtml } from "../utils/md";
import Dialog from "../components/dialog";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { db } from "../common/db";
import { getChangelog } from "../utils/version";
import { downloadUpdate } from "../utils/updater";
import { ErrorText } from "../components/error-text";
import { strings } from "@notesnook/intl";
import Field from "../components/field";
import { TextAreaField } from "../components/field/textarea-field";

type Check = { text: string; default?: boolean };
type Input = {
  title: string;
  defaultValue?: string;
  multiline?: boolean;
  helpText?: string;
  required?: boolean;
};
export type ConfirmDialogProps = BaseDialogProps<
  | false
  | {
      checks?: Record<string, boolean>;
      inputs?: Record<string, string>;
    }
> & {
  title: string;
  subtitle?: ReactNode;
  width?: number;
  positiveButtonText?: string;
  positiveButtonVariant?: ButtonProps["variant"];
  negativeButtonText?: string;
  message?: string;
  warnings?: string[];
  checks?: Record<string, Check>;
  inputs?: Record<string, Input>;
};

export const ConfirmDialog = DialogManager.register(function ConfirmDialog(
  props: ConfirmDialogProps
) {
  const {
    onClose,
    title,
    subtitle,
    width,
    negativeButtonText,
    positiveButtonText,
    positiveButtonVariant,
    message,
    warnings,
    checks,
    inputs
  } = props;
  const checkedItems = useRef<Record<string, boolean>>({} as any);
  const inputItems = useRef<Record<string, string>>({} as any);

  return (
    <Dialog
      testId="confirm-dialog"
      isOpen={true}
      title={title}
      width={width}
      description={subtitle}
      noScroll={!message && !warnings?.length && !inputs && !checks}
      onClose={() => onClose(false)}
      onOpen={() => {
        for (const checkId in checks) {
          checkedItems.current[checkId] = checks[checkId]?.default || false;
        }
        for (const inputId in inputs) {
          inputItems.current[inputId] = inputs[inputId]?.defaultValue || "";
        }
      }}
      positiveButton={
        positiveButtonText
          ? {
              text: positiveButtonText,
              onClick: () =>
                onClose({
                  checks: checkedItems.current,
                  inputs: inputItems.current
                }),
              autoFocus: !!positiveButtonText,
              variant: positiveButtonVariant
            }
          : undefined
      }
      negativeButton={
        negativeButtonText
          ? {
              text: negativeButtonText,
              onClick: () => onClose(false)
            }
          : undefined
      }
    >
      <Flex
        sx={{
          flexDirection: "column",
          // gap: 1,
          pb: !negativeButtonText && !positiveButtonText ? "spacing7" : 0,
          mb: "spacing7"
        }}
      >
        {message ? (
          <Text
            as="div"
            variant="body"
            sx={{ overflowWrap: "break-word" }}
            dangerouslySetInnerHTML={{ __html: mdToHtml(message) }}
          />
        ) : null}
        {warnings?.map((text) => (
          <ErrorText key={text} error={text} sx={{ mt: 0 }} />
        ))}
        {inputs
          ? Object.entries(inputs).map(([id, input]) =>
              input.multiline ? (
                <TextAreaField
                  key={id}
                  label={getInputLabel(input)}
                  sx={{ mt: "spacing6" }}
                  defaultValue={input.defaultValue}
                  required={input.required}
                  onChange={(e) => {
                    inputItems.current[id] = e.target.value;
                  }}
                />
              ) : (
                <Field
                  key={id}
                  label={getInputLabel(input)}
                  sx={{ mt: "spacing6" }}
                  defaultValue={input.defaultValue}
                  required={input.required}
                  onChange={(e) => {
                    inputItems.current[id] = e.target.value;
                  }}
                />
              )
            )
          : null}
        {checks ? (
          <Box sx={{ marginTop: "spacing6" }}>
            {Object.entries<Check>(checks).map(([id, check]) => (
              <Label
                key={id}
                id={id}
                sx={{
                  fontFamily: "body",
                  fontSize: "xs",
                  color: "paragraph",
                  lineHeight: 1,
                  display: "flex",
                  alignItems: "center",
                  gap: "spacing3"
                }}
              >
                <Checkbox
                  name={id}
                  defaultChecked={check.default}
                  sx={{
                    width: 15,
                    height: 15,
                    color: "accent",
                    marginRight: 0
                  }}
                  onChange={(e) =>
                    (checkedItems.current[id] = e.currentTarget.checked)
                  }
                />
                {check.text}
              </Label>
            ))}
          </Box>
        ) : null}
      </Flex>
    </Dialog>
  );
});

export function showMultiDeleteConfirmation(length: number) {
  return ConfirmDialog.show({
    title: strings.doActions.delete.item(length),
    subtitle: strings.moveToTrashDesc(
      db.settings.getTrashCleanupInterval() || 7
    ),
    positiveButtonText: strings.delete(),
    negativeButtonText: strings.no(),
    positiveButtonVariant: "new_error"
  });
}

export function showMultiPermanentDeleteConfirmation(length: number) {
  return ConfirmDialog.show({
    title: strings.doActions.permanentlyDelete.item(length),
    subtitle: strings.irreverisibleAction(),
    positiveButtonText: strings.yes(),
    negativeButtonText: strings.no(),
    positiveButtonVariant: "new_error"
  });
}

export async function showLogoutConfirmation() {
  return await ConfirmDialog.show({
    title: strings.logout(),
    subtitle: strings.logoutConfirmation(),
    positiveButtonText: strings.yes(),
    negativeButtonText: strings.no(),
    warnings: (await db.hasUnsyncedChanges())
      ? [strings.unsyncedChangesWarning()]
      : [],
    checks: {
      backup: {
        text: strings.backupDataBeforeLogout(),
        default: true
      }
    }
  });
}

export function showClearSessionsConfirmation() {
  return ConfirmDialog.show({
    title: strings.logoutAllOtherDevices(),
    subtitle: strings.logoutAllOtherDevicesDescription(),
    positiveButtonText: strings.yes(),
    negativeButtonText: strings.no()
  });
}

export function showUnpublishConfirmation() {
  return ConfirmDialog.show({
    title: strings.doActions.unpublish.note(1),
    subtitle: strings.unpublishNoteConfirm(),
    positiveButtonText: strings.yesUnpublish(),
    negativeButtonText: strings.cancel()
  });
}

export async function showUpdateAvailableNotice({
  version
}: {
  version: string;
}) {
  const changelog = await getChangelog(version);

  return showUpdateDialog({
    title: strings.newVersion(),
    subtitle: strings.newVersionAvailable(version),
    changelog,
    action: { text: strings.updateNow(), onClick: () => downloadUpdate() }
  });
}

type UpdateDialogProps = {
  title: string;
  subtitle: string;
  changelog: string;
  action: {
    text: string;
    onClick: () => void;
  };
};
async function showUpdateDialog({
  title,
  subtitle,
  changelog,
  action
}: UpdateDialogProps) {
  const result = await ConfirmDialog.show({
    title,
    subtitle,
    message: changelog,
    width: 500,
    positiveButtonText: action.text
  });
  if (result && action.onClick) action.onClick();
}

function getInputLabel(input: Input) {
  return input.helpText ? `${input.title} (${input.helpText})` : input.title;
}
