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

import { clipboard, environment, type PickedFile } from "@platform";
import Config from "../utils/config";
import { hashNavigate, getCurrentHash, navigate } from "../navigation";
import { db } from "./db";
import {
  areFeaturesAvailable,
  FeatureId,
  FeatureResult,
  isFeatureAvailable,
  sanitizeFilename
} from "@notesnook/common";
import { useStore as useUserStore } from "../stores/user-store";
import { useStore as useAppStore } from "../stores/app-store";
import {
  HomePage,
  ImageCompressionOptions,
  useStore as useSettingStore
} from "../stores/setting-store";
import { showToast } from "../utils/toast";
import { readFile, showFilePicker } from "../utils/file-picker";
import { logger } from "../utils/logger";
import { TaskManager } from "./task-manager";
import {
  EVENTS,
  Note,
  createInternalLink,
  parseInternalLink
} from "@notesnook/core";
import {
  createWritableStream,
  createWriteStream
} from "../utils/stream-saver";
import { FeatureDialog, FeatureKeys } from "../dialogs/feature-dialog";
import { User } from "@notesnook/core";
import { LegacyBackupFile } from "@notesnook/core";
import { useEditorStore } from "../stores/editor-store";
import { formatDate } from "@notesnook/core";
import { showPasswordDialog } from "../dialogs/password-dialog";
import { BackupPasswordDialog } from "../dialogs/backup-password-dialog";
import { Cipher, SerializedKey } from "@notesnook/crypto";
import { ChunkedStream } from "../utils/streams/chunked-stream";
import { isFeatureSupported } from "../utils/feature-check";
import { strings } from "@notesnook/intl";
import { ABYTES, streamablefs } from "./fs";
import { type ZipEntry } from "../utils/streams/unzip-stream";
import { ZipFile } from "../utils/streams/zip-stream";
import { ConfirmDialog, showLogoutConfirmation } from "../dialogs/confirm";
import { House } from "../components/icons";
import type { MenuItem } from "@notesnook/ui-kit";
import { showFeatureNotAllowedToast } from "./toasts";
import { UpgradeDialog } from "../dialogs/buy-dialog/upgrade-dialog";
import { setToolbarPreset } from "./toolbar-config";
import { TaskScheduler } from "../utils/task-scheduler";
import { path } from "@notesnook-importer/core/dist/src/utils/path";
import { useKeyStore } from "../interfaces/key-store";
import { whenDatabaseReady } from "../stores/boot-store";

export const CREATE_BUTTON_MAP = {
  notes: {
    get title() {
      return strings.addItem("note");
    },
    onClick: () =>
      whenDatabaseReady().then(() => useEditorStore.getState().newSession()),
    onAuxClick: () =>
      whenDatabaseReady().then(() => useEditorStore.getState().addTab())
  },
  notebooks: {
    get title() {
      return strings.addItem("notebook");
    },
    onClick: () => hashNavigate("/notebooks/create", { replace: true })
  },
  tags: {
    get title() {
      return strings.addItem("tag");
    },
    onClick: () => hashNavigate(`/tags/create`, { replace: true })
  },
  reminders: {
    get title() {
      return strings.addItem("reminder");
    },
    onClick: () => hashNavigate(`/reminders/create`, { replace: true })
  }
};

export async function introduceFeatures() {
  const hash = getCurrentHash().replace("#", "");
  if (!!hash || environment.isTesting) return;
  const features: FeatureKeys[] = [];
  for (const feature of features) {
    if (!Config.get(`feature:${feature}`)) {
      await FeatureDialog.show({ featureName: feature });
    }
  }
}

export const DEFAULT_CONTEXT = { colors: [], tags: [], notebook: {} };
export async function createBackup(
  options: {
    rescueMode?: boolean;
    noVerify?: boolean;
    mode?: "full" | "partial";
    background?: boolean;
  } = { mode: "partial" }
) {
  const { rescueMode, noVerify, mode, background } = options;
  const { isLoggedIn } = useUserStore.getState();
  const { encryptBackups, toggleEncryptBackups } = useSettingStore.getState();
  if (!isLoggedIn && encryptBackups) toggleEncryptBackups();

  const verified =
    rescueMode || encryptBackups || noVerify || (await verifyAccount());
  if (!verified) {
    showToast("error", `${strings.backupFailed()}: ${strings.verifyFailed()}.`);
    return false;
  }

  const encryptedBackups = !rescueMode && isLoggedIn && encryptBackups;

  const filename = sanitizeFilename(
    `${formatDate(Date.now(), {
      type: "date-time",
      dateFormat: "YYYY-MM-DD",
      timeFormat: "24-hour"
    })}-${new Date().getSeconds()}${mode === "full" ? "-full" : ""}`,
    { replacement: "-" }
  );
  const ext = "nnbackupz";
  const filePath = `${filename}.${ext}`;

  const encoder = new TextEncoder();
  const error = await TaskManager.startTask<Error | void>({
    type: background ? "status" : "modal",
    id: "creating-backup",
    title: strings.backingUpData(mode),
    subtitle: strings.backingUpDataWait(),
    action: async (report) => {
      const { createZipStream } = await import("../utils/streams/zip-stream");
      // a download on web; a file in the backup folder on desktop
      const writeStream =
        environment.platform === "web"
          ? await createWriteStream(filePath)
          : await createWritableStream(filePath);
      await new ReadableStream<ZipFile>({
        start() {},
        async pull(controller) {
          for await (const output of db.backup!.export({
            type: "web",
            encrypt: encryptedBackups,
            mode
          })) {
            if (output.type === "file") {
              const file = output;
              report({
                text: background
                  ? strings.creatingBackupNamed(file.path)
                  : strings.savingFile(file.path)
              });
              controller.enqueue({
                path: file.path,
                data: encoder.encode(file.data)
              });
            } else if (output.type === "attachment") {
              report({
                text: background
                  ? strings.creatingBackupNamed(output.hash)
                  : strings.savingAttachment(output.hash),
                total: output.total,
                current: output.current
              });
              const handle = await streamablefs.readFile(output.hash);
              if (!handle) continue;
              controller.enqueue({
                path: output.path,
                data: handle.readable
              });
            }
          }
          controller.close();
        }
      })
        .pipeThrough(createZipStream())
        .pipeTo(writeStream);
    }
  });
  if (error) {
    showToast(
      "error",
      `${strings.backupFailed()}: ${(error as Error).message}`
    );
    console.error(error);
  } else {
    const backupDirectory = useSettingStore.getState().backupStorageLocation;
    showToast(
      "success",
      environment.isDesktopApp
        ? `${strings.backupSavedAt(path.join(backupDirectory, filePath))}`
        : strings.backupSuccess()
    );
    await useSettingStore.getState().refreshBackupTime();
    return true;
  }
  return false;
}

export async function selectBackupFile() {
  const [file] = await showFilePicker({
    acceptedFileTypes: ".nnbackup,.nnbackupz"
  });
  if (!file) return;
  return file;
}

export async function importBackup() {
  const backupFile = await selectBackupFile();
  if (!backupFile) return false;
  await restoreBackupFile(backupFile);
  return true;
}

export async function restoreBackupFile(backupFile: PickedFile) {
  const isLegacy = !backupFile.name.endsWith(".nnbackupz");

  if (isLegacy) {
    const backup = JSON.parse(await readFile(backupFile));

    if (backup.data.iv && backup.data.salt) {
      await BackupPasswordDialog.show({
        validate: async ({ password, key }) => {
          if (!password && !key) return false;
          const error = await restoreWithProgress(backup, password, key);
          return !error;
        }
      });
    } else {
      await restoreWithProgress(backup);
    }
    await db.initCollections();
  } else {
    const { createUnzipIterator } = await import(
      "../utils/streams/unzip-stream"
    );

    let skipAttachments = false;
    if (!useUserStore.getState().isLoggedIn) {
      let hasAttachments = false;
      for await (const entry of createUnzipIterator(backupFile)) {
        if (
          entry.name.startsWith("attachments/") &&
          entry.name !== "attachments/.attachments_key"
        ) {
          hasAttachments = true;
          break;
        }
      }

      if (hasAttachments) {
        const result = await ConfirmDialog.show({
          title: strings.loginToRestoreAttachments(),
          subtitle: strings.loginToRestoreAttachmentsDesc(),
          positiveButtonText: strings.yes(),
          negativeButtonText: strings.no()
        });
        if (!result) return;
        skipAttachments = true;
      }
    }

    const error = await TaskManager.startTask<Error | void>({
      title: strings.restoringBackup(),
      subtitle: strings.restoringBackupDesc(),
      type: "modal",
      action: async (report) => {
        let cachedPassword: string | undefined = undefined;
        let cachedKey: string | undefined = undefined;
        // const { read, totalFiles } = await Reader(backupFile);
        const entries: ZipEntry[] = [];
        const attachments: ZipEntry[] = [];
        let attachmentsKey: SerializedKey | Cipher<"base64"> | undefined;
        let filesProcessed = 0;
        const skippedAttachments = new Set<string>();

        let isValid = false;
        for await (const entry of createUnzipIterator(backupFile)) {
          if (entry.name === ".nnbackup") {
            isValid = true;
            continue;
          }
          if (!skipAttachments && entry.name === "attachments/.attachments_key")
            attachmentsKey = JSON.parse(await entry.text()) as
              | SerializedKey
              | Cipher<"base64">;
          else if (!skipAttachments && entry.name.startsWith("attachments/"))
            attachments.push(entry);
          else if (!entry.name.startsWith("attachments/")) entries.push(entry);
        }
        if (!isValid)
          console.warn(
            "The backup file does not contain the verification .nnbackup file."
          );

        await db.transaction(async () => {
          for (const entry of entries) {
            const backup = JSON.parse(await entry.text());
            if (backup.encrypted) {
              if (!cachedPassword && !cachedKey) {
                const result = await BackupPasswordDialog.show({
                  validate: async ({ password, key: encryptionKey }) => {
                    if (!password && !encryptionKey) return false;
                    const skipped = await db.backup?.import(backup, {
                      password,
                      encryptionKey,
                      attachmentsKey
                    });
                    skipped?.forEach((hash) => skippedAttachments.add(hash));
                    cachedPassword = password;
                    cachedKey = encryptionKey;
                    return true;
                  }
                });
                if (!result) break;
              } else
                (
                  await db.backup?.import(backup, {
                    password: cachedPassword,
                    encryptionKey: cachedKey,
                    attachmentsKey
                  })
                )?.forEach((hash) => skippedAttachments.add(hash));
            } else {
              (await db.backup?.import(backup, { attachmentsKey }))?.forEach(
                (hash) => skippedAttachments.add(hash)
              );
            }

            report({
              text: `Processed ${entry.name}`,
              current: filesProcessed++,
              total: entries.length
            });
          }
        });
        await db.initCollections();

        let current = 0;
        for (const entry of attachments) {
          const hash = entry.name.replace("attachments/", "");

          report({
            text: `Importing attachment ${hash}`,
            total: attachments.length,
            current: current++
          });

          const attachment = await db.attachments.attachment(hash);
          if (!attachment || skippedAttachments.has(hash)) continue;

          await streamablefs.deleteFile(attachment.hash);
          const handle = await streamablefs.createFile(
            attachment.hash,
            attachment.size,
            attachment.mimeType
          );
          await entry
            .stream()
            .pipeThrough(
              new ChunkedStream(
                attachment.chunkSize + ABYTES,
                isFeatureSupported("opfs") ? "copy" : "nocopy"
              )
            )
            .pipeTo(handle.writeable);
        }
      }
    });
    if (error) {
      console.error(error);
      showToast("error", `${strings.restoreFailed()}: ${error.message}`);
    } else {
      showToast("success", strings.backupRestored());
    }
  }
}

async function restoreWithProgress(
  backup: LegacyBackupFile,
  password?: string,
  key?: string
) {
  return await TaskManager.startTask<Error | void>({
    title: strings.restoringBackup(),
    subtitle: strings.restoringBackupDesc(),
    type: "modal",
    action: (report) => {
      db.eventManager.subscribe(
        EVENTS.migrationProgress,
        ({
          collection,
          total,
          current
        }: {
          collection: string;
          total: number;
          current: number;
        }) => {
          report({
            text: strings.restoringCollection(collection),
            current,
            total
          });
        }
      );

      report({ text: strings.restoring() });
      return restore(backup, password, key);
    }
  });
}

export async function verifyAccount() {
  if (!(await db.user?.getUser())?.email) return true;
  return await showPasswordDialog({
    title: strings.verifyItsYou(),
    subtitle: strings.enterAccountPasswordDesc(),
    inputs: {
      password: {
        label: strings.password(),
        autoComplete: "current-password"
      }
    },
    validate: async ({ password }) => {
      return !!password && (await db.user?.verifyPassword(password));
    }
  });
}

export function totalSubscriptionConsumed(user: User) {
  if (!user) return 0;
  const start = user.subscription?.start;
  const end = user.subscription?.expiry;
  if (!start || !end) return 0;

  const total = end - start;
  const consumed = Date.now() - start;

  return Math.round((consumed / total) * 100);
}

async function restore(
  backup: LegacyBackupFile,
  password?: string,
  encryptionKey?: string
) {
  try {
    await db.backup?.import(backup, { password, encryptionKey });
    showToast("success", strings.backupRestored());
  } catch (e) {
    logger.error(e as Error, "Could not restore the backup");
    showToast(
      "error",
      `${strings.backupFailed()}: ${(e as Error).message || e}`
    );
  }
}

export async function logout() {
  const result = await showLogoutConfirmation();
  if (!result) return;

  if (result.checks?.backup) {
    try {
      await createBackup({ mode: "partial" });
    } catch (e) {
      logger.error(e, "Failed to take backup before logout");
      if (
        !(await ConfirmDialog.show({
          title: strings.failedToTakeBackup(),
          subtitle: strings.failedToTakeBackupMessage(),
          negativeButtonText: strings.no(),
          positiveButtonText: strings.yes()
        }))
      )
        return;
    }
  }

  await TaskManager.startTask({
    type: "modal",
    title: strings.loggingOut(),
    subtitle: strings.pleaseWait(),
    action: () => db.user.logout(true)
  });
  showToast("success", strings.loggedOut());
}

export function createSetDefaultHomepageMenuItem(
  id: string,
  type: HomePage["type"],
  availability: FeatureResult<"customHomepage">
) {
  const homepage = useSettingStore.getState().homepage;
  return {
    key: "set-as-homepage",
    type: "button",
    title: strings.setAsHomepageTitle(),
    isChecked: homepage?.id === id && homepage?.type === type,
    premium: !availability.isAllowed,
    onClick: withFeatureCheck(availability, async () => {
      if (homepage?.id === id && homepage?.type === type)
        useSettingStore.getState().setHomepage();
      else {
        useSettingStore.getState().setHomepage({ id, type });
      }
    }),
    iconComponent: House
  } as MenuItem;
}

export async function checkFeature<TId extends FeatureId>(
  idOrFeature: TId | FeatureResult<TId>,
  { type = "dialog", value }: { value?: number; type?: "toast" | "dialog" } = {}
) {
  const result =
    typeof idOrFeature === "object"
      ? idOrFeature
      : await isFeatureAvailable(idOrFeature, value);
  if (!result.isAllowed) {
    type === "dialog"
      ? await UpgradeDialog.show({ feature: result })
      : showFeatureNotAllowedToast(result);
    return false;
  }
  return true;
}

export function withFeatureCheck<TId extends FeatureId>(
  idOrFeature: TId | FeatureResult<TId> | undefined,
  callback: (...args: any[]) => Promise<void> | void
) {
  return async (...args: any[]) => {
    if (idOrFeature && !(await checkFeature(idOrFeature))) return;
    await callback(...args);
  };
}

export async function resetFeatures() {
  const features = await areFeaturesAvailable([
    "customHomepage",
    "customToolbarPreset",
    "markdownShortcuts",
    "fontLigatures",
    "fullQualityImages",
    "defaultSidebarTab",
    "disableTrashCleanup",
    "syncControls",
    "fullOfflineMode",
    "appLock",
    "defaultNotebookAndTag"
  ]);
  if (!features.appLock.isAllowed) {
    await useKeyStore.getState().disable();
  }

  if (!features.customHomepage.isAllowed)
    useSettingStore.getState().setHomepage();

  if (!features.customToolbarPreset.isAllowed)
    await setToolbarPreset("default");

  if (!features.markdownShortcuts.isAllowed)
    useSettingStore.getState().toggleMarkdownShortcuts(false);

  if (!features.fontLigatures.isAllowed)
    useSettingStore.getState().toggleFontLigatures(false);

  if (!features.fullQualityImages.isAllowed)
    useSettingStore
      .getState()
      .setImageCompression(ImageCompressionOptions.ENABLE);

  if (!features.defaultSidebarTab.isAllowed)
    useSettingStore.getState().setDefaultSidebarTab("home");

  if (!features.disableTrashCleanup.isAllowed)
    useSettingStore.getState().setTrashCleanupInterval(7);

  if (!features.syncControls.isAllowed) {
    useAppStore.setState({
      isSyncEnabled: true,
      isAutoSyncEnabled: true,
      isRealtimeSyncEnabled: true
    });
  }

  if (!features.fullOfflineMode.isAllowed)
    useSettingStore.getState().toggleFullOfflineMode(false);

  if (!features.defaultNotebookAndTag.isAllowed) {
    db.settings.setDefaultNotebook(undefined);
    db.settings.setDefaultTag(undefined);
  }
}

export async function scheduleExpiredNotesDeletion() {
  await db.notes.deleteExpiredNotes();
  await TaskScheduler.stop("delete-expired-notes");
  TaskScheduler.register("delete-expired-notes", "0 0 * * *", async () => {
    await db.notes.deleteExpiredNotes();
  });
}

export async function handleInternalLink(url: string, openInNewTab?: boolean) {
  const link = parseInternalLink(url);
  if (!link) return;
  if (link.type === "note") {
    await useEditorStore.getState().openSession(link.id, {
      activeBlockId: link.params?.blockId || undefined,
      openInNewTab
    });
  } else if (link.type === "notebook") {
    navigate(`/notebooks/${link.id}`);
  } else if (link.type === "tag") {
    navigate(`/tags/${link.id}`);
  } else if (link.type === "color") {
    navigate(`/colors/${link.id}`);
  }
}

export function truncateString(str: string, maxLength = 100) {
  return str.length > maxLength ? str.substring(0, maxLength) + "..." : str;
}

export async function copyNoteLink(note: Note) {
  const link = createInternalLink("note", note.id);
  await clipboard.write({
    "text/plain": link,
    "text/html": `<a href="${link}">${note.title}</a>`,
    "text/markdown": `[${note.title}](${link})`
  });
}
