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

import { forwardRef, useEffect, useState } from "react";
import { strings } from "@notesnook/intl";
import Field, { FieldProps } from ".";
import { useTimer } from "../../hooks/use-timer";

export type CodeFieldProps = Omit<
  FieldProps,
  "icon" | "iconButton" | "textButton"
> & {
  timerId: string;
  sendLabel?: string;
  codeSent?: boolean;
  canSend?: boolean;
  onSend: () => Promise<boolean>;
};

export const CodeField = forwardRef<HTMLInputElement, CodeFieldProps>(
  function CodeField(props, ref) {
    const {
      timerId,
      sendLabel = strings.sendCode(),
      codeSent,
      canSend = true,
      onSend,
      ...fieldProps
    } = props;
    const [isSending, setIsSending] = useState(false);
    const { elapsed, enabled, setEnabled } = useTimer(timerId, 60);

    useEffect(() => {
      if (codeSent) setEnabled(false);
    }, [codeSent, setEnabled]);

    return (
      <Field
        {...fieldProps}
        ref={ref}
        textButton={{
          label: enabled ? sendLabel : strings.resendCode(elapsed),
          loading: isSending,
          disabled: !canSend || !enabled,
          onClick: async () => {
            setIsSending(true);
            try {
              if (await onSend()) setEnabled(false);
            } finally {
              setIsSending(false);
            }
          }
        }}
      />
    );
  }
);
