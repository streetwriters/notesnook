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

import { useState } from "react";
import { FileManager } from "../../views/file-manager";
import { useEditorStore } from "../../stores/editor-store";
import { Button, Flex, Text } from "@theme-ui/components";
import {
  ChevronDown,
  CloudLock,
  LocalDisk,
  Download,
  Uploading,
  Share,
  Folder
} from "../icons";
import {
  DEFAULT_JOURNAL_NAME,
  JOURNAL_EXTENSION,
  useJournalMode,
  useStore as useOnlineSyncStore
} from "../../stores/online-sync-store";
import { useStore as useAppStore } from "../../stores/app-store";
import { JournalsDialog } from "../../dialogs/journals-dialog";
import { SettingsDialog } from "../../dialogs/settings";
import {
  ONLINE_JOURNALS_ENABLED,
  appoCodename,
  appoVersionLabel
} from "../../common/appo-version";

export const JOURNAL_BAR_HEIGHT = 30;

/**
 * Always-visible bar at the top of the app: the journal's name as
 * "<name>.appo" and where it is kept (this device only, or also online).
 */
export function JournalBar() {
  const [backup, setBackup] = useState<"backup" | "upload">();
  const shared = useOnlineSyncStore((s) => s.shared);
  const loaded = useOnlineSyncStore((s) => s.loaded);
  const name = useOnlineSyncStore((s) => s.journalName);
  const username = useOnlineSyncStore((s) => s.username);
  const sessionExpired = useOnlineSyncStore((s) => s.sessionExpired);
  const owner = useOnlineSyncStore((s) => s.owner);
  const role = useOnlineSyncStore((s) => s.role);
  const syncState = useAppStore((s) => s.syncStatus.key);
  const mode = useJournalMode();
  if (!loaded) return null;

  const online = ONLINE_JOURNALS_ENABLED && mode === "online";
  const label = !online
    ? "Locale · su questo dispositivo"
    : sessionExpired
    ? "Online · sign in to sync"
    : syncState === "syncing"
    ? "Online · syncing…"
    : syncState === "failed"
    ? "Online · not synced, retrying"
    : owner
    ? role === "read"
      ? `Shared by ${owner} · read only`
      : `Shared by ${owner} · you can write`
    : `Online · encrypted on the server (${username})`;

  return (
    <>
      {backup && (
        <FileManager
          key={backup}
          initialMode={backup}
          title={name || DEFAULT_JOURNAL_NAME}
          close={() => setBackup(undefined)}
          open={(id) => {
            setBackup(undefined);
            void useEditorStore.getState().openSession(id);
          }}
        />
      )}
      <Flex
        data-test-id="journal-bar"
        sx={{
          flexShrink: 0,
          height: JOURNAL_BAR_HEIGHT,
          alignItems: "center",
          justifyContent: "center",
          gap: 2,
          px: 2,
          // Appotree's blue bar with a gold mark.
          background: "linear-gradient(90deg, #173f5e, #20547b)",
          borderBottom: "2px solid #edc16b",
          overflow: "hidden"
        }}
      >
        <Button
          variant="secondary"
          title="Your journals: switch, create, rename"
          onClick={() => JournalsDialog.show({})}
          sx={{
            bg: "rgba(255,255,255,0.12)",
            ":hover": { bg: "rgba(255,255,255,0.2) !important" },
            p: 0,
            px: 2,
            borderRadius: "default",
            minWidth: 0,
            maxWidth: "50%",
            display: "flex",
            alignItems: "center",
            gap: "2px"
          }}
        >
          <Text
            id="journal-file-name"
            sx={{
              fontWeight: "bold",
              fontSize: "body",
              color: "#ffffff",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              display: "block"
            }}
          >
            {(name || DEFAULT_JOURNAL_NAME) + JOURNAL_EXTENSION}
          </Text>
          <ChevronDown size={14} color="icon" />
        </Button>
        <Button
          id="journal-storage-mode"
          variant="secondary"
          title="Change where the journal is kept"
          onClick={() => SettingsDialog.show({ activeSection: "sync" })}
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            py: "2px",
            px: 2,
            borderRadius: 100,
            minWidth: 0,
            border: "1px solid",
            borderColor: online
              ? sessionExpired || syncState === "failed"
                ? "#f7a19b"
                : "#8fd3a6"
              : "rgba(255,255,255,0.45)",
            bg: "transparent",
            ":hover": { bg: "rgba(255,255,255,0.12) !important" }
          }}
        >
          {shared ? (
            <Share size={14} color="#c8f0d5" />
          ) : online ? (
            <CloudLock
              size={14}
              color={sessionExpired ? "#f7a19b" : "#c8f0d5"}
            />
          ) : (
            <LocalDisk size={14} color="#ffffff" />
          )}
          <Text
            sx={{
              fontSize: "subBody",
              color: "#e9f1f7",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis"
            }}
          >
            {label}
          </Text>
        </Button>
        <Text
          id="appo-version"
          title={`Appojournal ${appoVersionLabel()} «${appoCodename() ?? ""}»`}
          sx={{
            fontSize: "subBody",
            color: "#edc16b",
            whiteSpace: "nowrap",
            flexShrink: 0
          }}
        >
          {appoVersionLabel().split(" · ")[0]}
          {appoCodename() && (
            <Text
              as="span"
              sx={{
                display: "inline",
                fontStyle: "italic",
                color: "inherit",
                fontSize: "inherit"
              }}
            >
              {` · ${appoCodename()}`}
            </Text>
          )}
        </Text>
      </Flex>
      <Flex
        sx={{
          flexShrink: 0,
          alignItems: "center",
          justifyContent: "flex-start",
          gap: "4px",
          p: "4px",
          background: "background",
          borderBottom: "1px solid var(--border)",
          "& > button": {
            flex: ["1 1 0", "0 0 auto"],
            minWidth: 0,
            minHeight: 34,
            px: [1, 2],
            py: "4px",
            fontSize: "12px",
            whiteSpace: "nowrap",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "4px"
          },
          "& > button svg": { flexShrink: 0 }
        }}
      >
        <Button
          variant="secondary"
          title="File system: apri e gestisci i tuoi quaderni .appo"
          onClick={() => JournalsDialog.show({})}
        >
          <Folder size={15} /> Quaderni
        </Button>
        <Button variant="secondary" onClick={() => setBackup("backup")}>
          <Download size={15} /> Scarica backup
        </Button>
        <Button
          variant="secondary"
          disabled={role === "read"}
          onClick={() => setBackup("upload")}
        >
          <Uploading size={15} /> Carica backup
        </Button>
      </Flex>
    </>
  );
}
