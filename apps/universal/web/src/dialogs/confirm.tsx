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

import { Checkbox, Flex, Label, Text, Box } from "@notesnook/ui-kit";
import { useRef } from "react";
import { mdToHtml } from "../utils/md";
import Dialog from "../components/dialog";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { db } from "../common/db";
import { getChangelog } from "../utils/version";
import { ErrorText } from "../components/error-text";
import { strings } from "@notesnook/intl";
import Field from "../components/field";
import { updater } from "@platform";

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
  subtitle?: string;
  width?: number;
  positiveButtonText?: string;
  positiveButtonVariant?: string;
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
  // Defaults are set once, when the dialog renders: setting them when it
  // opens would undo a check or an input made before that.
  const checkedItems = useRef<Record<string, boolean>>(
    Object.fromEntries(
      Object.entries(checks || {}).map(([id, check]) => [
        id,
        check?.default || false
      ])
    )
  );
  const inputItems = useRef<Record<string, string>>(
    Object.fromEntries(
      Object.entries(inputs || {}).map(([id, input]) => [
        id,
        input?.defaultValue || ""
      ])
    )
  );

  return (
    <Dialog
      testId="confirm-dialog"
      isOpen={true}
      title={title}
      width={width}
      description={subtitle}
      noScroll={!message && !warnings?.length && !inputs && !checks}
      onClose={() => onClose(false)}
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
          ? Object.entries(inputs).map(([id, input]) => (
              <Field
                as={input.multiline ? "textarea" : "input"}
                key={id}
                label={input.title}
                helpText={input.helpText}
                defaultValue={input.defaultValue}
                required={input.required}
                onChange={(e) => {
                  inputItems.current[id] = e.target.value;
                }}
              />
            ))
          : null}
        {checks ? (
          <Box sx={{ marginTop: "spacing4" }}>
            {Object.entries<Check>(checks).map(([id, check]) => (
              <Label
                key={id}
                id={id}
                sx={{
                  fontFamily: "body",
                  fontSize: "md",
                  color: "paragraph",
                  lineHeight: 1.4,
                  display: "flex",
                  alignItems: "center",
                  gap: "spacing3"
                }}
              >
                <Checkbox
                  name={id}
                  defaultChecked={check.default}
                  sx={{
                    width: 18,
                    height: 18,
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
    action: { text: strings.updateNow(), onClick: () => updater.download() }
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
