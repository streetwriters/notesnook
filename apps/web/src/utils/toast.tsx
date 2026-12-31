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

const TOAST_ICONS = {
  error: { icon: Warning, color: "icon-error" },
  success: { icon: CheckCircleSimple, color: "accent" },
  warn: { icon: WarningTriangle, color: "orange" },
  info: { icon: Info, color: "icon-secondary" }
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
      position: "bottom-right",
      style: {
        maxWidth: 400,
        padding: 0,
        background: "none",
        boxShadow: "none"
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
  const { icon: Icon, color } = TOAST_ICONS[type];
  return (
    <ScopedThemeProvider>
      <Flex
        data-test-id="toast"
        sx={{
          // cancels the margin that react-hot-toast puts around the message
          m: "-4px -10px",
          p: "spacing5",
          gap: "spacing3",
          bg: "background",
          border: "1px solid",
          borderColor: "border",
          borderRadius: "radius2",
          boxShadow: "0px 5px 27px 0px rgba(39, 39, 39, 0.06)",
          alignItems: "flex-start"
        }}
      >
        <Icon size={16} color={color} sx={{ height: 18 }} />
        <Flex sx={{ flexDirection: "column", gap: "spacing3", minWidth: 0 }}>
          <Text
            data-test-id="toast-message"
            variant="body"
            sx={{
              fontSize: "body",
              fontWeight: 500,
              lineHeight: "18px",
              color: "heading",
              overflowWrap: "anywhere"
            }}
          >
            {message}
          </Text>
          {actions?.length ? (
            <Flex sx={{ gap: "spacing6", flexWrap: "wrap" }}>
              {actions.map((action) => (
                <Button
                  variant="new_anchor"
                  sx={{
                    display: "flex",
                    height: "auto",
                    p: 0,
                    m: 0,
                    flexShrink: 0,
                    fontSize: "body",
                    fontWeight: 600,
                    lineHeight: "18px",
                    textDecoration: "none",
                    color: action.type || "accent"
                  }}
                  key={action.text}
                  onClick={action.onClick}
                >
                  {action.text}
                </Button>
              ))}
            </Flex>
          ) : null}
        </Flex>
        <Flex sx={{ height: 18, alignItems: "center", flexShrink: 0 }}>
          <Button
            variant="tertiary"
            data-test-id="toast-close"
            title={strings.close()}
            onClick={onClose}
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              size: 16,
              borderRadius: "4px",
              color: "icon-secondary",
              ":hover:not(:disabled):not(:active), :active:not(:disabled)": {
                bg: "hover",
                color: "icon",
                opacity: 1
              }
            }}
          >
            <Close size={12} color="inherit" />
          </Button>
        </Flex>
      </Flex>
    </ScopedThemeProvider>
  );
}
