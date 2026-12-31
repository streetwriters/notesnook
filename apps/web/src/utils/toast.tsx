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
import { Button } from "@notesnook/ui";
import { ScopedThemeProvider } from "../components/theme-provider";
import {
  CheckCircleSimple,
  Close,
  Info,
  Warning,
  WarningTriangle
} from "../components/icons";
import toast from "react-hot-toast";
import { strings } from "@notesnook/intl";

type ToastType = "success" | "error" | "warn" | "info";
type ToastAction = {
  text: string;
  onClick: () => void;
  type?: "accent" | "paragraph";
};

const TOAST_STYLES = {
  error: {
    icon: Warning,
    iconColor: "icon-error",
    background: "background-error",
    border: "border-error"
  },
  success: {
    icon: CheckCircleSimple,
    iconColor: "accent",
    background: "background-success",
    border: "border-success"
  },
  warn: {
    icon: WarningTriangle,
    iconColor: "icon-secondary",
    background: "background",
    border: "border"
  },
  info: {
    icon: Info,
    iconColor: "icon-secondary",
    background: "background",
    border: "border"
  }
} as const;

export function showToast(
  type: ToastType,
  message: string,
  actions?: ToastAction[],
  hideAfter = 5000
): { hide: () => void } {
  const id = toast(
    <ToastContainer
      type={type}
      message={message}
      actions={actions}
      onClose={() => toast.dismiss(message)}
    />,
    {
      duration: hideAfter || Infinity,
      id: message,
      position: "bottom-center",
      style: {
        maxWidth: 480,
        padding: 0,
        background: "none"
      }
    }
  );
  return { hide: () => toast.dismiss(id) };
}

type ToastContainerProps = {
  type: ToastType;
  onClose: () => void;
  message: string;
  actions?: ToastAction[];
};

function ToastContainer(props: ToastContainerProps) {
  const { type, message, actions, onClose } = props;
  const { icon: Icon, iconColor, background, border } = TOAST_STYLES[type];
  return (
    <ScopedThemeProvider>
      <Flex
        data-test-id="toast"
        sx={{
          // cancels the margin that react-hot-toast puts around the message
          m: "-4px -10px",
          p: "spacing3",
          gap: "spacing3",
          bg: background,
          border: "1px solid",
          borderColor: border,
          borderRadius: "radius2",
          alignItems: "center"
        }}
      >
        <Icon size={15} color={iconColor} sx={{ flexShrink: 0 }} />
        <Text
          data-test-id="toast-message"
          variant="body"
          sx={{ fontSize: "body", fontWeight: 500, color: "heading" }}
        >
          {message}
        </Text>
        {actions?.map((action) => (
          <Button
            variant="new_anchor"
            sx={{
              display: "flex",
              height: "auto",
              p: 0,
              m: 0,
              flexShrink: 0,
              fontSize: "body",
              textDecoration: "none",
              color: action.type || "accent"
            }}
            key={action.text}
            onClick={action.onClick}
          >
            {action.text}
          </Button>
        ))}
        <Button
          variant="tertiary"
          data-test-id="toast-close"
          title={strings.close()}
          onClick={onClose}
          sx={{ display: "flex", flexShrink: 0 }}
        >
          <Close size={11} color="icon-secondary" />
        </Button>
      </Flex>
    </ScopedThemeProvider>
  );
}
