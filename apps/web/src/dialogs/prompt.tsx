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

import { useRef } from "react";
import Field from "../components/field";
import Dialog from "../components/dialog";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { strings } from "@notesnook/intl";
import useMobile from "../hooks/use-mobile";

export type PromptDialogProps = BaseDialogProps<undefined | string> & {
  title: string;
  description?: string;
  defaultValue?: string;
  /** Hide what is typed, for passwords. */
  password?: boolean;
  /** Keep short tree prompts visible above the mobile keyboard. */
  compact?: boolean;
  submitText?: string;
};

export const PromptDialog = DialogManager.register(function PromptDialog(
  props: PromptDialogProps
) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isMobile = useMobile();
  return (
    <Dialog
      isOpen={true}
      title={props.title}
      description={props.description}
      sx={
        props.compact && isMobile
          ? {
              position: "absolute",
              top: "max(12px, env(safe-area-inset-top))",
              left: "12px",
              right: "12px",
              width: "auto",
              height: "auto",
              maxHeight: "calc(100dvh - 24px)",
              "& button": { minHeight: "44px" }
            }
          : undefined
      }
      onClose={() => props.onClose(props.defaultValue)}
      positiveButton={{
        text: props.submitText || strings.submit(),
        onClick: () => props.onClose(inputRef.current?.value || "")
      }}
      negativeButton={{
        text: strings.cancel(),
        onClick: () => props.onClose(props.defaultValue)
      }}
    >
      <Field
        inputRef={inputRef}
        defaultValue={props.defaultValue}
        type={props.password ? "password" : undefined}
        aria-label={props.title}
        styles={
          props.compact && isMobile
            ? { input: { fontSize: "16px", minHeight: "44px" } }
            : undefined
        }
        autoFocus
        onKeyUp={(e) => {
          if (e.key == "Enter") props.onClose(inputRef.current?.value || "");
        }}
      />
    </Dialog>
  );
});
