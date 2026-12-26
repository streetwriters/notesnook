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

import { useEffect, useState } from "react";
import useMobile from "../../hooks/use-mobile";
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
  Folder,
  FileTree
} from "../icons";
import {
  DEFAULT_JOURNAL_NAME,
  JOURNAL_EXTENSION,
  useJournalMode,
  useStore as useOnlineSyncStore
} from "../../stores/online-sync-store";
import { useStore as useAppStore } from "../../stores/app-store";
import { JournalsDialog } from "../../dialogs/journals-dialog";
import { ShareJournalDialog } from "../../dialogs/share-journal-dialog";
import { showActiveNotePublication } from "../../dialogs/public-note-dialog";
import { SettingsDialog } from "../../dialogs/settings";
import Dialog from "../dialog";
import { NoteTree } from "../../views/note-tree";
import { AppEventManager, AppEvents } from "../../common/app-events";
import {
  ONLINE_JOURNALS_ENABLED,
  appoCodename,
  appoVersionLabel
} from "../../common/appo-version";

/**
 * Always-visible bar at the top of the app: the journal's name as
 * "<name>.appo" and where it is kept (this device only, or also online).
 */
export function JournalBar() {
  const isMobile = useMobile();
  const [backup, setBackup] = useState<"backup" | "upload">();
  const [mobilePanel, setMobilePanel] = useState<"tree" | "actions">();
  const shared = useOnlineSyncStore((s) => s.shared && !s.accessRevoked);
  const pending = useOnlineSyncStore(s => s.pendingInvites);
  const loaded = useOnlineSyncStore((s) => s.loaded);
  const name = useOnlineSyncStore((s) => s.journalName);
  const username = useOnlineSyncStore((s) => s.username);
  const sessionExpired = useOnlineSyncStore((s) => s.sessionExpired);
  const owner = useOnlineSyncStore((s) => s.owner);
  const role = useOnlineSyncStore((s) => s.role);
  const accessRevoked = useOnlineSyncStore((s) => s.accessRevoked);
  const syncState = useAppStore((s) => s.syncStatus.key);
  const mode = useJournalMode();

  const online = ONLINE_JOURNALS_ENABLED && mode === "online";
  // Refresh when returning to the app and while waiting for acceptance.
  useEffect(() => {
    if (!online || !username || owner || sessionExpired) return;
    const update = () => {
      if (!document.hidden && navigator.onLine) void useOnlineSyncStore.getState().refreshMembers();
    };
    document.addEventListener("visibilitychange",update);
    window.addEventListener("online",update);
    const timer = pending ? window.setInterval(update,30000) : undefined;
    return () => {
      document.removeEventListener("visibilitychange",update);
      window.removeEventListener("online",update);
      window.clearInterval(timer);
    };
  },[online,username,owner,sessionExpired,pending]);
  const sharingLabel = shared ? "Condiviso" : pending ? "In attesa" : "Condividi";
  const label = !online
    ? "Locale · su questo dispositivo"
    : sessionExpired
    ? "Online · accedi per sincronizzare"
    : accessRevoked
    ? "Accesso revocato · copia sul dispositivo"
    : syncState === "syncing"
    ? "Online · sincronizzazione…"
    : syncState === "failed"
    ? "Online · sincronizzazione sospesa"
    : owner
    ? role === "read"
      ? `Condiviso da ${owner} · solo lettura`
      : `Condiviso da ${owner} · lettura e scrittura`
    : `Online · cifrato sul server (${username})`;

  const fileName = (name || DEFAULT_JOURNAL_NAME) + JOURNAL_EXTENSION;
  const compactStatus = !online
    ? "Locale"
    : sessionExpired
    ? "Accedi online"
    : accessRevoked
    ? "Accesso revocato"
    : syncState === "syncing"
    ? "Sincronizzazione…"
    : syncState === "failed"
    ? "Sincronizzazione sospesa"
    : shared
    ? role === "read"
      ? "Condiviso · Lettura"
      : "Condiviso"
    : "Online";

  async function shareJournal() {
    await ShareJournalDialog.show({ name: name || DEFAULT_JOURNAL_NAME });
    await useOnlineSyncStore.getState().refresh();
  }

  function closeMobileTree(openEditor = false) {
    setMobilePanel(undefined);
    if (openEditor) AppEventManager.publish(AppEvents.toggleEditor, true);
  }

  return (
    <>
      {isMobile && mobilePanel === "tree" && (
        <Dialog isOpen noScroll title="Albero delle note" onClose={() => closeMobileTree()}
          sx={{ width: "100%", height: "var(--app-viewport-height, 100dvh)",
            maxHeight: "var(--app-viewport-height, 100dvh)", borderRadius: 0,
            position: "absolute", top: "var(--app-viewport-top, 0px)", left: 0,
            boxSizing: "border-box", paddingTop: "env(safe-area-inset-top, 0px)",
            paddingBottom: "env(safe-area-inset-bottom, 0px)",
            paddingLeft: "env(safe-area-inset-left, 0px)", paddingRight: "env(safe-area-inset-right, 0px)" }}
          titleAction={<Button variant="secondary" onClick={() => closeMobileTree()}
            sx={{ minHeight: 44, px: 3 }}>Chiudi</Button>}>
          <Flex sx={{ flex: 1, minHeight: 0, flexDirection: "column", pt: 2 }}>
            <NoteTree onNoteOpened={() => closeMobileTree(true)} />
          </Flex>
        </Dialog>
      )}
      {isMobile && mobilePanel === "actions" && (
        <Dialog isOpen title="Azioni del quaderno" onClose={() => setMobilePanel(undefined)}
          negativeButton={{ text: "Chiudi", onClick: () => setMobilePanel(undefined) }}
          sx={{ paddingTop: "env(safe-area-inset-top, 0px)", paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
          <Flex sx={{ flexDirection: "column", gap: 2, "& button": { minHeight: 44 } }}>
            {online && username && !owner && <Button variant="secondary" onClick={() => {
              setMobilePanel(undefined); setTimeout(() => void showActiveNotePublication(), 0);
            }}>Pubblica la nota aperta</Button>}
            <Button variant="secondary" onClick={() => { setMobilePanel(undefined); setBackup("backup"); }}>
              <Download size={16} /> Scarica backup
            </Button>
            <Button variant="secondary" disabled={role === "read"}
              onClick={() => { setMobilePanel(undefined); setBackup("upload"); }}>
              <Uploading size={16} /> Carica backup
            </Button>
            <a href="/installazione.html" target="_blank" rel="noopener noreferrer"
              style={{ padding: "12px 4px" }}>Guida all’installazione sul telefono</a>
          </Flex>
        </Dialog>
      )}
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
        role="banner"
        aria-label="Intestazione Appojournal"
        data-test-id="journal-bar"
        data-sharing={shared ? "shared" : pending ? "pending" : "private"}
        sx={{
          // La barra rimane fuori dalle aree scorrevoli dell'editor.
          flex: "0 0 auto",
          flexShrink: 0,
          flexDirection: "column",
          py: "4px",
          alignItems: "stretch",
          gap: "4px",
          px: 2,
          // 1.41: a shared journal has a teal header for both owner and recipient.
          // Text and the sharing icon convey the same status without relying on colour.
          background: shared ? "linear-gradient(90deg, #08483f, #08665b)" : "linear-gradient(90deg, #173f5e, #20547b)",
          borderBottom: shared ? "2px solid #70e1c0" : "2px solid #edc16b",
          position: "relative",
          zIndex: 4,
          minWidth: 0
        }}
      >
        {loaded && (
          <Flex sx={{ alignItems: "center", gap: "4px", minWidth: 0 }}>
            <Button
              variant="secondary"
              title={`${fileName} – Gestisci quaderni`}
              aria-label={`Quaderno aperto: ${fileName}. Gestisci quaderni`}
              onClick={() => JournalsDialog.show({})}
              sx={{
                bg: "rgba(255,255,255,0.12)",
                ":hover": { bg: "rgba(255,255,255,0.2) !important" },
                p: 0,
                px: 2,
                borderRadius: "default",
                minWidth: 0,
                maxWidth: isMobile ? "none" : "calc(100% - 76px)",
                flex: "1 1 0%",
                minHeight: 32,
                py: "4px",
                justifyContent: "flex-start",
                textAlign: "left",
                display: "flex",
                alignItems: "center",
                gap: "2px"
              }}
            >
              <svg
                width="20"
                height="20"
                style={{ flexShrink: 0 }}
                aria-hidden="true"
              >
                <use href="#full-logo" />
              </svg>
              <Text
                id="journal-file-name"
                sx={{
                  fontWeight: "bold",
                  fontSize: isMobile ? "16px" : "body",
                  color: "#ffffff",
                  minWidth: 0,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  lineHeight: isMobile ? 1.25 : undefined,
                  display: "block"
                }}
              >
                {fileName}
              </Text>
              <ChevronDown size={14} color="white" sx={{ flexShrink: 0 }} />
            </Button>
            <Button
              variant="secondary"
              aria-label="Gestisci quaderni"
              title="Gestisci quaderni"
              onClick={() => JournalsDialog.show({})}
              sx={{
                minHeight: 32,
                px: 2,
                py: "4px",
                display: "flex",
                alignItems: "center",
                gap: "4px",
                flexShrink: 0,
                bg: "rgba(255,255,255,0.12)",
                color: "white",
                fontSize: "subBody",
                ":hover": { bg: "rgba(255,255,255,0.2) !important" }
              }}
            >
              <Folder size={16} color="white" /> Quaderni
            </Button>
          </Flex>
        )}
        <Flex sx={{ alignItems: "center", gap: "6px", minWidth: 0 }}>
          <Text
            id="appo-version"
            title={`Appojournal ${appoVersionLabel()} «${
              appoCodename() ?? ""
            }»`}
            sx={{
              fontSize: isMobile ? "14px" : "subBody",
              color: "#edc16b",
              fontWeight: "bold",
              display: "flex",
              minWidth: 0,
              flex: "1 1 0%",
              whiteSpace: "nowrap",
              lineHeight: 1.3
            }}
          >
            <span style={{ flexShrink: 0 }}>
              Appojournal {appoVersionLabel().split(" · ")[0]}
            </span>
            {appoCodename() && (
              <span
                style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  marginLeft: 4
                }}
              >
                · {appoCodename()}
              </span>
            )}
          </Text>
          {loaded && (
            <Button
              id="journal-storage-mode"
              variant="secondary"
              title={label}
              aria-label={label}
              onClick={() => SettingsDialog.show({ activeSection: "sync" })}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                py: "2px",
                px: 2,
                borderRadius: 100,
                minWidth: 0,
                marginLeft: "auto",
                flex: "0 1 auto",
                maxWidth: isMobile ? "35%" : "45%",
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
                {isMobile ? compactStatus : label}
              </Text>
            </Button>
          )}
        </Flex>
      </Flex>
      {loaded && (
        <Flex
          sx={{
            flex: "0 0 auto",
            alignItems: "center",
            justifyContent: "flex-start",
            flexWrap: "wrap",
            gap: "4px",
            p: "4px",
            background: "background",
            minWidth: 0,
            zIndex: 3,
            borderBottom: "1px solid var(--border)",
            "& > button": {
              flex: ["1 1 auto", "0 0 auto"],
              minWidth: 0,
              minHeight: isMobile ? 44 : 40,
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
            title="Apri albero delle note"
            aria-label="Apri albero delle note"
            onClick={() => {
              if (isMobile) { setMobilePanel("tree"); return; }
              const app = useAppStore.getState();
              if (app.isFocusMode) app.toggleFocusMode();
              app.setNavigationTab("notebooks");
              setTimeout(
                () => AppEventManager.publish(AppEvents.toggleSideMenu, true),
                0
              );
            }}
          >
            <FileTree size={15} /> Albero
          </Button>
          {online && username && !owner && !sessionExpired && !accessRevoked && (
            <Button
              variant="secondary"
              aria-label={sharingLabel + (shared || pending ? " · Gestisci condivisione" : " il quaderno")}
              title={sharingLabel + (pending ? " · Inviti in attesa: " + pending : "")}
              sx={shared ? {bg:"#08665b",color:"white",":hover":{bg:"#08483f"}} : pending ? {bg:"#ffedbf",color:"#583800"} : {}}
              onClick={() => void shareJournal()}
            >
              <Share size={15} /> <span aria-live="polite">{sharingLabel}</span>
            </Button>
          )}
          {!isMobile && online && username && !owner && (
            <Button
              variant="secondary"
              aria-label="Pubblica la nota aperta"
              title="Pubblica la nota aperta in sola lettura"
              onClick={showActiveNotePublication}
            >
              Pubblica nota
            </Button>
          )}
          {isMobile ? <Button variant="secondary" aria-label="Altre azioni del quaderno"
            onClick={() => setMobilePanel("actions")}>Altro</Button> : <>
          <Button
            variant="secondary"
            aria-label="Scarica backup"
            title="Scarica backup"
            onClick={() => setBackup("backup")}
          >
            <Download size={15} /> {isMobile ? "Scarica" : "Scarica backup"}
          </Button>
          <Button
            variant="secondary"
            disabled={role === "read"}
            aria-label="Carica backup"
            title="Carica backup"
            onClick={() => setBackup("upload")}
          >
            <Uploading size={15} /> {isMobile ? "Carica" : "Carica backup"}
          </Button>
          </>}
        </Flex>
      )}
    </>
  );
}
