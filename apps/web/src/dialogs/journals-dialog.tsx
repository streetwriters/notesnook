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
import { Box, Button, Flex, Text } from "@theme-ui/components";
import Dialog from "../components/dialog";
import Field from "../components/field";
import { BaseDialogProps, DialogManager } from "../common/dialog-manager";
import {
  CloudLock,
  Download,
  Edit,
  LocalDisk,
  Loading,
  Plus,
  Share,
  Trash
} from "../components/icons";
import type { OnlineJournal, SharedJournal } from "@notesnook/core";
import { db } from "../common/db";
import {
  JournalEntry,
  createJournal,
  removeJournal,
  switchJournal
} from "../common/journals";
import {
  DEFAULT_JOURNAL_NAME,
  JOURNAL_EXTENSION,
  cleanJournalName,
  useStore as useOnlineSyncStore
} from "../stores/online-sync-store";
import { ConfirmDialog } from "./confirm";
import { JournalSetupDialog, ChoiceButton } from "./journal-setup-dialog";
import { showPasswordDialog } from "./password-dialog";
import { showToast } from "../utils/toast";
import { ONLINE_JOURNALS_ENABLED } from "../common/appo-version";
import { showOnlineSyncDialog } from "./online-sync-dialog";
import { ShareJournalDialog } from "./share-journal-dialog";

/**
 * All journals (.appo): the ones on this device, local or online, and the
 * ones in the online account that are not on this device yet. Opening
 * another journal reloads the app behind the passphrase.
 */
export const JournalsDialog = DialogManager.register(function JournalsDialog(
  props: BaseDialogProps<boolean>
) {
  const { onClose } = props;
  const journals = useOnlineSyncStore((s) => s.journals);
  const journalId = useOnlineSyncStore((s) => s.journalId);
  const currentName = useOnlineSyncStore((s) => s.journalName);
  const username = useOnlineSyncStore((s) => s.username);
  const [view, setView] = useState<"online" | "local">(
    ONLINE_JOURNALS_ENABLED ? "online" : "local"
  );
  const [online, setOnline] = useState<OnlineJournal[] | undefined>();
  const [onlineError, setOnlineError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [shares, setShares] = useState<SharedJournal[]>();
  const currentShared = useOnlineSyncStore((s) => s.shared);
  const currentOwner = useOnlineSyncStore((s) => s.owner);

  const loadShares = () =>
    db.appoSync
      .listShares()
      .then(setShares)
      .catch(() => setShares([]));

  useEffect(() => {
    if (!ONLINE_JOURNALS_ENABLED || !username) return;
    db.appoSync
      .listJournals()
      .then(setOnline)
      .catch((e) => setOnlineError(e instanceof Error ? e.message : String(e)));
    loadShares();
  }, [username]);

  // Online journals of this account that are not on this device.
  const onDevice = new Set(
    journals
      .filter((j) => j.online?.username === username && !j.online?.owner)
      .map((j) => j.online?.space || "main")
  );
  const shareKey = (owner: string, space?: string) =>
    `${owner}/${space || "main"}`;
  const sharedOnDevice = new Map(
    journals
      .filter((j) => j.online?.owner && j.online.username === username)
      .map((j) => [shareKey(j.online!.owner!, j.online!.space), j])
  );

  const acceptShare = async (share: SharedJournal) => {
    const ok = await ConfirmDialog.show({
      title: `Join ${share.name}${JOURNAL_EXTENSION}?`,
      message: `${share.owner} shares this journal with you (${
        share.role === "read" ? "read only" : "you can read and write"
      }). Their security code is ${
        share.ownerCode
      }. Compare it with them (by phone or in person): if it is the same, the invite really comes from them.`,
      positiveButtonText: "Accept and open",
      negativeButtonText: "Not now"
    });
    if (!ok) return;
    setBusy(shareKey(share.owner, share.space));
    try {
      await db.appoSync.acceptShare(share.owner, share.space);
      await openShare({ ...share, status: "accepted" });
    } catch (e) {
      setBusy(undefined);
      showToast("error", e instanceof Error ? e.message : String(e));
    }
  };

  const openShare = async (share: SharedJournal) => {
    setBusy(shareKey(share.owner, share.space));
    const session = await db.appoSync.sharedSession(share);
    const id = await createJournal(share.name, session);
    await switchJournal(id);
  };

  const leaveShare = async (share: SharedJournal) => {
    const pending = share.status === "pending";
    const ok = await ConfirmDialog.show({
      title: pending
        ? `Decline the invite to ${share.name}${JOURNAL_EXTENSION}?`
        : `Leave ${share.name}${JOURNAL_EXTENSION}?`,
      message: pending
        ? `${share.owner} can invite you again later.`
        : `You can no longer open it online. A copy on this device stays until you remove it. ${share.owner} can invite you again.`,
      positiveButtonText: pending ? "Decline" : "Leave",
      negativeButtonText: "Cancel"
    });
    if (!ok) return;
    await db.appoSync.leaveShare(share.owner, share.space);
    await loadShares();
  };
  const onlineSorted = [...(online || [])].sort(
    (a, b) => Number(onDevice.has(a.id)) - Number(onDevice.has(b.id))
  );

  const open = async (id: string) => {
    setBusy(id);
    await switchJournal(id);
  };

  const download = async (journal: OnlineJournal) => {
    setBusy(journal.id);
    const session = await db.appoSync.exportSession();
    const id = await createJournal(journal.name, {
      ...session,
      space: journal.id === "main" ? undefined : journal.id
    });
    await switchJournal(id);
  };

  /** A separate local journal with what the server has now. */
  const downloadCopy = async (journal: OnlineJournal) => {
    const ok = await ConfirmDialog.show({
      title: `Download a copy of ${journal.name}${JOURNAL_EXTENSION}?`,
      message:
        "The server's version is downloaded into a new journal on this device. The copy is local only: changing it does not change the online journal, and the journals you already have stay as they are.",
      positiveButtonText: "Download copy",
      negativeButtonText: "Cancel"
    });
    if (!ok) return;
    setBusy(journal.id);
    const session = await db.appoSync.exportSession();
    const date = new Date().toISOString().slice(0, 10);
    const id = await createJournal(
      cleanJournalName(`${journal.name} (server copy ${date})`),
      { ...session, space: journal.id === "main" ? undefined : journal.id },
      true
    );
    await switchJournal(id);
  };

  const remove = async (journal: JournalEntry) => {
    const ok = await ConfirmDialog.show({
      title: `Remove ${journal.name}${JOURNAL_EXTENSION} from this device?`,
      message: journal.online
        ? "It is deleted from this device. The online copy stays in your account, and you can download it again."
        : "It is deleted from this device for good. It has no online copy: export a backup first if you want to keep it.",
      positiveButtonText: "Remove",
      negativeButtonText: "Cancel"
    });
    if (!ok) return;
    await removeJournal(journal.id);
    await useOnlineSyncStore.getState().refresh();
    showToast("success", `${journal.name}${JOURNAL_EXTENSION} removed`);
  };

  const deleteOnline = async (journal: OnlineJournal) => {
    const ok = await showPasswordDialog({
      title: `Delete ${journal.name}${JOURNAL_EXTENSION} from the server?`,
      message:
        "Every entry of this journal is deleted from your online account. This cannot be undone.",
      inputs: {
        password: { label: "Online password", autoComplete: "current-password" }
      },
      validate: async ({ password }) => {
        await db.appoSync.deleteJournal(journal.id, password);
        return true;
      }
    });
    if (ok) setOnline((list) => list?.filter((j) => j.id !== journal.id));
  };

  return (
    <Dialog
      testId="journals-dialog"
      isOpen={true}
      title="I miei quaderni"
      description="Ogni quaderno è un file .appo cifrato con la propria chiave. Quando apri un altro quaderno, inserisci la password per continuare."
      onClose={() => onClose(false)}
      positiveButton={{
        text:
          view === "online" && !username ? "Accedi online" : "Nuovo quaderno",
        onClick: async () => {
          if (view === "online" && !username) {
            onClose(false);
            const result = await showOnlineSyncDialog("login");
            if (result) await useOnlineSyncStore.getState().onSignedIn(result);
            return;
          }
          if (await NewJournalDialog.show({ initialMode: view })) onClose(true);
        }
      }}
      negativeButton={{ text: "Chiudi", onClick: () => onClose(false) }}
      width={560}
    >
      <Flex sx={{ gap: 1, mb: 2 }}>
        <Button
          variant={view === "online" ? "accent" : "secondary"}
          sx={{ flex: 1, minHeight: 38 }}
          onClick={() => setView("online")}
        >
          <CloudLock size={16} /> Online
        </Button>
        <Button
          variant={view === "local" ? "accent" : "secondary"}
          sx={{ flex: 1, minHeight: 38 }}
          onClick={() => setView("local")}
        >
          <LocalDisk size={16} /> Locali
        </Button>
      </Flex>
      <Text variant="subtitle" mb={1}>
        {view === "online"
          ? "Quaderni online"
          : "Quaderni su questo dispositivo"}
      </Text>
      {view === "online" && !username && !journals.some((j) => j.online) && (
        <Text variant="body" mb={2}>
          Accedi o crea un account per aprire il tuo primo quaderno online.
        </Text>
      )}
      {view === "online" && !username && (
        <Button
          variant="secondary"
          sx={{ mb: 2 }}
          onClick={async () => {
            onClose(false);
            const result = await showOnlineSyncDialog("signup");
            if (result) await useOnlineSyncStore.getState().onSignedIn(result);
          }}
        >
          Crea account online
        </Button>
      )}
      <Flex sx={{ flexDirection: "column", gap: 1 }}>
        {journals
          .filter((j) => (view === "online" ? !!j.online : !j.online))
          .map((j) => {
            const current = j.id === journalId;
            const name =
              (current ? currentName : j.name) || DEFAULT_JOURNAL_NAME;
            return (
              <Row
                key={j.id}
                id={`journal-${j.id}`}
                icon={
                  j.online?.owner || (current && currentShared) ? (
                    <Share size={18} />
                  ) : j.online ? (
                    <CloudLock size={18} />
                  ) : (
                    <LocalDisk size={18} />
                  )
                }
                title={name + JOURNAL_EXTENSION}
                subtitle={
                  j.online?.owner
                    ? `Shared by ${j.online.owner} · ${
                        j.online.role === "read" ? "read only" : "you can write"
                      }`
                    : j.online
                    ? `Online · ${j.online.username}`
                    : "Locale · su questo dispositivo"
                }
                current={current}
              >
                {current ? (
                  <>
                    {ONLINE_JOURNALS_ENABLED && username && !currentOwner && (
                      <Button
                        id="share-journal"
                        variant="accent"
                        title="Share with other accounts"
                        onClick={async () => {
                          await ShareJournalDialog.show({ name });
                          await useOnlineSyncStore.getState().refresh();
                        }}
                        sx={{ display: "flex", alignItems: "center", gap: 1 }}
                      >
                        <Share size={14} color="white" /> Share
                      </Button>
                    )}
                    {!currentOwner && (
                      <Button
                        variant="secondary"
                        title="Rename"
                        onClick={() =>
                          JournalSetupDialog.show({ renameOnly: true })
                        }
                      >
                        <Edit size={14} />
                      </Button>
                    )}
                  </>
                ) : (
                  <>
                    <Button
                      variant="accent"
                      disabled={!!busy}
                      onClick={() => open(j.id)}
                    >
                      {busy === j.id ? <Loading size={14} /> : "Open"}
                    </Button>
                    {j.id !== "main" && (
                      <Button
                        variant="secondary"
                        title="Remove from this device"
                        disabled={!!busy}
                        onClick={() => remove(j)}
                      >
                        <Trash size={14} />
                      </Button>
                    )}
                  </>
                )}
              </Row>
            );
          })}
      </Flex>

      {view === "online" &&
        ONLINE_JOURNALS_ENABLED &&
        username &&
        shares &&
        shares.length > 0 && (
          <>
            <Text variant="subtitle" mt={3} mb={1}>
              Shared with you
            </Text>
            <Flex sx={{ flexDirection: "column", gap: 1 }}>
              {shares.map((share) => {
                const key = shareKey(share.owner, share.space);
                const here = sharedOnDevice.get(key);
                const pending = share.status === "pending";
                return (
                  <Row
                    key={key}
                    id={`shared-${share.owner}-${share.space}`}
                    icon={<Share size={18} />}
                    title={share.name + JOURNAL_EXTENSION}
                    subtitle={`${pending ? "Invite from" : "Shared by"} ${
                      share.owner
                    } · ${
                      share.role === "read" ? "read only" : "you can write"
                    }${here ? " · on this device" : ""}`}
                  >
                    {pending ? (
                      <Button
                        variant="accent"
                        disabled={!!busy}
                        onClick={() => acceptShare(share)}
                      >
                        {busy === key ? <Loading size={14} /> : "Accept"}
                      </Button>
                    ) : (
                      !here && (
                        <Button
                          variant="accent"
                          disabled={!!busy}
                          onClick={() => openShare(share)}
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
                          {busy === key ? (
                            <Loading size={14} />
                          ) : (
                            <>
                              <Download size={14} color="white" /> Open here
                            </>
                          )}
                        </Button>
                      )
                    )}
                    <Button
                      variant="secondary"
                      title={pending ? "Decline" : "Leave this journal"}
                      disabled={!!busy}
                      onClick={() => leaveShare(share)}
                    >
                      {pending ? "Decline" : <Trash size={14} />}
                    </Button>
                  </Row>
                );
              })}
            </Flex>
          </>
        )}

      {view === "online" && ONLINE_JOURNALS_ENABLED && username && (
        <>
          <Text variant="subtitle" mt={3} mb={1}>
            On the server, in account {username}
          </Text>
          <Text variant="subBody" mb={1} sx={{ display: "block" }}>
            What your online account holds now. "Copy" downloads the server's
            version as a separate local journal, to compare or restore, without
            touching the others.
          </Text>
          {onlineError ? (
            <Text variant="error">{onlineError}</Text>
          ) : !online ? (
            <Loading size={16} />
          ) : (
            <Flex sx={{ flexDirection: "column", gap: 1 }}>
              {onlineSorted.map((j) => {
                const here = onDevice.has(j.id);
                return (
                  <Row
                    key={j.id}
                    id={`online-${j.id}`}
                    icon={<CloudLock size={18} />}
                    title={j.name + JOURNAL_EXTENSION}
                    subtitle={`${
                      here ? "Also on this device" : "Not on this device yet"
                    } · ${serverSummary(j)}`}
                  >
                    {!here && (
                      <Button
                        variant="accent"
                        disabled={!!busy}
                        onClick={() => download(j)}
                        sx={{ display: "flex", alignItems: "center", gap: 1 }}
                      >
                        {busy === j.id ? (
                          <Loading size={14} />
                        ) : (
                          <>
                            <Download size={14} color="white" /> Open here
                          </>
                        )}
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      title="Download the server's version as a separate local copy"
                      disabled={!!busy}
                      onClick={() => downloadCopy(j)}
                    >
                      Copy
                    </Button>
                    {!here && (
                      <Button
                        variant="secondary"
                        title="Delete from the server"
                        disabled={!!busy}
                        onClick={() => deleteOnline(j)}
                      >
                        <Trash size={14} />
                      </Button>
                    )}
                  </Row>
                );
              })}
            </Flex>
          )}
        </>
      )}
    </Dialog>
  );
});

function serverSummary(journal: OnlineJournal) {
  if (journal.items === undefined) return "online";
  if (!journal.items) return "empty on the server";
  const kb = (journal.bytes || 0) / 1024;
  const size =
    kb < 1024
      ? `${Math.max(1, Math.round(kb))} KB`
      : `${(kb / 1024).toFixed(1)} MB`;
  const saved = journal.updatedAt
    ? `, last saved ${new Date(journal.updatedAt).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
      })}`
    : "";
  return `${journal.items} encrypted items (${size})${saved}`;
}

function Row(props: {
  id: string;
  icon: JSX.Element;
  title: string;
  subtitle: string;
  current?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Flex
      id={props.id}
      sx={{
        alignItems: "center",
        gap: 2,
        p: 2,
        border: "1px solid",
        borderColor: props.current ? "accent" : "border",
        borderRadius: "default",
        bg: props.current ? "shade" : "background"
      }}
    >
      <Box sx={{ flexShrink: 0 }}>{props.icon}</Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Text
          sx={{
            fontWeight: "bold",
            display: "block",
            color: "heading",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap"
          }}
        >
          {props.title}
          {props.current && (
            <Text as="span" variant="subBody" sx={{ ml: 1, color: "accent" }}>
              open now
            </Text>
          )}
        </Text>
        <Text variant="subBody" sx={{ display: "block" }}>
          {props.subtitle}
        </Text>
      </Box>
      <Flex sx={{ gap: 1, flexShrink: 0 }}>{props.children}</Flex>
    </Flex>
  );
}

/** Creates a new journal on this device (local, or online in the account). */
export const NewJournalDialog = DialogManager.register(
  function NewJournalDialog(
    props: BaseDialogProps<boolean> & { initialMode?: "online" | "local" }
  ) {
    const { onClose } = props;
    const username = useOnlineSyncStore((s) => s.username);
    const [name, setName] = useState("");
    const [mode, setMode] = useState<"local" | "online">(
      props.initialMode || (username ? "online" : "local")
    );
    const [error, setError] = useState<string>();
    const [loading, setLoading] = useState(false);

    const create = async () => {
      setError(undefined);
      setLoading(true);
      try {
        const clean = cleanJournalName(name);
        let id: string;
        if (mode === "online" && username) {
          const space = await db.appoSync.createJournal(clean);
          const session = await db.appoSync.exportSession();
          id = await createJournal(
            clean,
            { ...session, space },
            false,
            undefined,
            true
          );
        } else id = await createJournal(clean);
        await switchJournal(id);
        onClose(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setLoading(false);
      }
    };

    return (
      <Dialog
        testId="new-journal-dialog"
        isOpen={true}
        title="New journal"
        description="A new, empty .appo journal with its own encryption key. The app reopens on it: enter your passphrase to continue."
        onClose={() => onClose(false)}
        positiveButton={{
          text: "Create and open",
          loading,
          disabled: loading,
          onClick: create
        }}
        negativeButton={{ text: "Cancel", onClick: () => onClose(false) }}
      >
        <Flex sx={{ alignItems: "flex-end", gap: 1 }}>
          <Field
            id="new-journal-name"
            label="Journal name"
            autoFocus
            placeholder="e.g. Travel, Work, Dreams"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            sx={{ flex: 1 }}
          />
          <Text sx={{ fontWeight: "bold", pb: "10px" }}>
            {JOURNAL_EXTENSION}
          </Text>
        </Flex>
        <Flex sx={{ flexDirection: "column", gap: 1, mt: 3 }}>
          <ChoiceButton
            id="new-journal-local"
            selected={mode === "local"}
            onClick={() => setMode("local")}
            icon={<LocalDisk size={20} />}
            title="Local only"
            text="Only on this device. Nothing is sent anywhere."
          />
          <ChoiceButton
            id="new-journal-online"
            selected={mode === "online"}
            disabled={!ONLINE_JOURNALS_ENABLED || !username}
            onClick={() => setMode("online")}
            icon={<CloudLock size={20} />}
            title={
              username
                ? `Online, in account ${username}`
                : "Online, end-to-end encrypted"
            }
            text={
              ONLINE_JOURNALS_ENABLED && username
                ? "Also stored encrypted in your account, so you can open it on your other devices."
                : "Accedi a un quaderno online per crearne un altro."
            }
          />
        </Flex>
        {error && (
          <Text variant="error" mt={1}>
            {error}
          </Text>
        )}
      </Dialog>
    );
  }
);
