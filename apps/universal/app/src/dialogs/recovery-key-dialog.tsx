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

import { useRef, useState } from "react";
import {
  Button,
  Flex,
  QRCode,
  ScrollContainer,
  Text,
  dataColor,
  type QRCodeHandle
} from "@notesnook/ui-kit";
import { clipboard, files } from "@platform";
import { NotesnookLogo } from "../assets";
import { db } from "../common/db";
import Config from "../utils/config";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import { usePromise } from "@notesnook/common";
import { strings } from "@notesnook/intl";
import {
  Copy,
  Download,
  FloppyDisk,
  RecoveryKeyShieldCheck,
  type Icon
} from "../components/icons";
import Dialog from "../components/dialog";
import { Loader } from "../components/loader";

type RecoveryKeyDialogProps = BaseDialogProps<false>;

export const RecoveryKeyDialog = DialogManager.register(
  function RecoveryKeyDialog(props: RecoveryKeyDialogProps) {
    const key = usePromise(() =>
      db.user.getMasterKey().then((key) => key?.key)
    );

    return (
      <Dialog
        testId="recovery-key-dialog"
        isOpen={true}
        title={strings.saveRecoveryKey()}
        description={strings.saveRecoveryKeyDesc()}
        width={500}
        positiveButton={{
          text: strings.keyBackedUp(),
          onClick: () => {
            Config.set("recoveryKeyBackupDate", Date.now());
            props.onClose(false);
          }
        }}
      >
        <Flex sx={{ flexDirection: "column", mb: "spacing7" }}>
          <Flex sx={{ height: 1, bg: "separator", my: "spacing6" }} />
          {key.status !== "fulfilled" ? (
            <Loader title={strings.gettingEncryptionKey()} />
          ) : (
            <SaveRecoveryKey recoveryKey={key.value} />
          )}
        </Flex>
      </Dialog>
    );
  }
);

function ActionButton(props: {
  id: string;
  icon: Icon;
  text: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="new_anchor"
      data-test-id={props.id}
      onClick={props.onClick}
      sx={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        textDecoration: "none",
        gap: "spacing3",
        bg: "background",
        border: "1px solid",
        borderColor: "border",
        borderRadius: "radius2",
        p: "spacing4",
        width: "100%"
      }}
    >
      <Flex
        sx={{
          width: 30,
          height: 30,
          borderRadius: 5,
          bg: dataColor("#0088361a"),
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0
        }}
      >
        <props.icon size={15} color="icon" />
      </Flex>
      <Text sx={{ fontSize: "sm", fontWeight: 500, color: "heading" }}>
        {props.text}
      </Text>
    </Button>
  );
}

export function SaveRecoveryKey({ recoveryKey }: { recoveryKey?: string }) {
  const [activeButton, setActiveButton] = useState<string | null>(null);
  const qrRef = useRef<QRCodeHandle>(null);

  function flash(key: string) {
    setActiveButton(key);
    setTimeout(() => setActiveButton(null), 2000);
  }

  const handleCopy = async () => {
    if (!recoveryKey) return;
    await clipboard.write({ "text/plain": recoveryKey });
    flash("copy");
  };

  const handleSaveToFile = async () => {
    if (!recoveryKey) return;
    const email = (await db.user.getUser())?.email || "user";
    const file = await files.create(`${email}-notesnook-recoverykey.txt`);
    await file.write(new TextEncoder().encode(recoveryKey));
    await file.close();
    flash("download");
  };

  const handleCopyQRCode = async () => {
    if (!qrRef.current) return;
    try {
      const png = await qrRef.current.toPNG();
      await clipboard.writeImage(
        new Blob([png as BlobPart], { type: "image/png" })
      );
    } catch {
      if (recoveryKey) await clipboard.write({ "text/plain": recoveryKey });
    }
    flash("copyQR");
  };

  const handleDownloadQRCode = async () => {
    if (!qrRef.current) return;
    const email = (await db.user.getUser())?.email || "user";
    const png = await qrRef.current.toPNG();
    const file = await files.create(`${email}-notesnook-recoverykey.png`);
    await file.write(png);
    await file.close();
    flash("saveQR");
  };

  return (
    <Flex sx={{ flexDirection: "column", gap: "spacing4" }}>
      <Flex
        sx={{
          flexDirection: "column",
          gap: "spacing4",
          bg: "background-secondary",
          px: "spacing3",
          py: "spacing4",
          borderRadius: "radius2",
          width: "100%"
        }}
      >
        <Flex
          sx={{
            alignItems: "center",
            flexDirection: "row",
            gap: "spacing3"
          }}
        >
          <RecoveryKeyShieldCheck size={15} color="accent" />
          <Text sx={{ fontSize: "xs", fontWeight: 400, color: "accent" }}>
            {strings.saveYourRecoveryKey()}
          </Text>
        </Flex>
        <Flex
          sx={{
            bg: "background-tertiary",
            border: "1px dashed",
            borderColor: "accent",
            borderRadius: "radius2",
            p: "spacing4",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%"
          }}
        >
          <ScrollContainer sx={{ flex: 1, minWidth: 0 }}>
            <Text
              selectable
              data-test-id={recoveryKey ? "recovery-key" : undefined}
              sx={{
                lineHeight: 1,
                color: "paragraph",
                fontWeight: 400,
                fontSize: "3xs"
              }}
            >
              {recoveryKey ? recoveryKey : strings.loading()}
            </Text>
          </ScrollContainer>
          <Flex
            onClick={handleCopy}
            sx={{
              alignItems: "center",
              flexDirection: "row",
              gap: "spacing3",
              flexShrink: 0,
              cursor: "pointer"
            }}
          >
            <Copy size={15} color="accent" />
            <Text sx={{ fontSize: "xs", fontWeight: 500, color: "accent" }}>
              {activeButton === "copy" ? strings.copied() : strings.copy()}
            </Text>
          </Flex>
        </Flex>
      </Flex>
      <Flex
        sx={{
          flexDirection: "row",
          gap: "spacing4",
          bg: "background-secondary",
          p: "spacing4",
          borderRadius: "radius2",
          width: "100%"
        }}
      >
        <Flex
          sx={{
            bg: "background",
            border: "1px solid",
            borderColor: "border-secondary",
            flexShrink: 0
          }}
        >
          <QRCode
            ref={qrRef}
            value={recoveryKey || ""}
            size={150}
            ecLevel="M"
            logo={{
              src: NotesnookLogo,
              width: 40,
              height: 40,
              padding: "square"
            }}
          />
        </Flex>
        <Flex
          sx={{
            flex: 1,
            flexDirection: "column",
            gap: "spacing3",
            justifyContent: "center",
            minWidth: 0
          }}
        >
          <ActionButton
            id="copy-qr"
            icon={Copy}
            text={
              activeButton === "copyQR"
                ? strings.copied()
                : strings.copyToClipboard()
            }
            onClick={handleCopyQRCode}
          />
          <ActionButton
            id="save-qr"
            icon={FloppyDisk}
            text={
              activeButton === "saveQR"
                ? strings.saved()
                : strings.saveQRImage()
            }
            onClick={handleDownloadQRCode}
          />
          <ActionButton
            id="download-key"
            icon={Download}
            text={
              activeButton === "download"
                ? strings.downloaded()
                : strings.downloadTextFile()
            }
            onClick={handleSaveToFile}
          />
        </Flex>
      </Flex>
    </Flex>
  );
}
