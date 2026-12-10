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

import Config from "../utils/config";
import { hashNavigate, getCurrentHash, navigate } from "../navigation";
import { db } from "./db";
import {
  areFeaturesAvailable,
  FeatureId,
  FeatureResult,
  formatBytes,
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
import { ProgressReportCallback, TaskManager } from "./task-manager";
import { EVENTS, parseInternalLink } from "@notesnook/core";
import { createWritableStream, desktop } from "./desktop-bridge";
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
import { ABYTES, streamablefs } from "../interfaces/fs";
import { type ZipEntry } from "../utils/streams/unzip-stream";
import { ZipFile } from "../utils/streams/zip-stream";
import { ConfirmDialog, showLogoutConfirmation } from "../dialogs/confirm";
import { Home } from "../components/icons";
import { MenuItem } from "@notesnook/ui";
import { showFeatureNotAllowedToast } from "./toasts";
import { UpgradeDialog } from "../dialogs/buy-dialog/upgrade-dialog";
import { setToolbarPreset } from "./toolbar-config";
import { useKeyStore } from "../interfaces/key-store";
import { TaskScheduler } from "../utils/task-scheduler";
import { path } from "@notesnook-importer/core/dist/src/utils/path";

export const CREATE_BUTTON_MAP = {
  notes: {
    title: strings.addItem("note"),
    onClick: () => useEditorStore.getState().newSession(),
    onAuxClick: () => useEditorStore.getState().addTab()
  },
  notebooks: {
    title: strings.addItem("notebook"),
    onClick: () => hashNavigate("/notebooks/create", { replace: true })
  },
  tags: {
    title: strings.addItem("tag"),
    onClick: () => hashNavigate(`/tags/create`, { replace: true })
  },
  reminders: {
    title: strings.addItem("reminder"),
    onClick: () => hashNavigate(`/reminders/create`, { replace: true })
  }
};

export async function introduceFeatures() {
  const hash = getCurrentHash().replace("#", "");
  if (!!hash || IS_TESTING) return;
  const features: FeatureKeys[] = [];
  for (const feature of features) {
    if (!Config.get(`feature:${feature}`)) {
      await FeatureDialog.show({ featureName: feature });
    }
  }
}

export const DEFAULT_CONTEXT = { colors: [], tags: [], notebook: {} };

async function checkStorageSpace() {
  try {
    const free = await desktop?.backups.freeSpace.query();
    if (free === undefined) return;
    const size = (await db.attachments.totalSize()) || 0;
    const required = size * 1.1 + 100 * 1024 * 1024;
    return free < required ? required : undefined;
  } catch {
    // unknown free space should never block the backup
  }
}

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

  const error = await TaskManager.startTask<Error | void>({
    type: background ? "status" : "modal",
    id: "creating-backup",
    title: strings.backingUpData(mode),
    subtitle: strings.backingUpDataWait(),
    action: async (report) => {
      try {
        if (mode === "full") {
          const required = await checkStorageSpace();
          if (required !== undefined)
            throw new Error(
              `${strings.notEnoughStorageSpace()} ${strings.freeSpaceWarning(
                formatBytes(required)
              )}`
            );
        }
        const { createZipStream } = await import("../utils/streams/zip-stream");
        const writeStream = await createWritableStream(filePath);
        const files = backupToZipFiles(
          { encrypt: encryptedBackups, mode, background },
          report
        );
        await new ReadableStream<ZipFile>(
          {
            async pull(controller) {
              const { value, done } = await files.next();
              if (done) controller.close();
              else controller.enqueue(value);
            },
            async cancel() {
              await files.return(undefined);
            }
          },
          { highWaterMark: 0 }
        )
          .pipeThrough(createZipStream())
          .pipeTo(writeStream);
      } catch (e) {
        // status tasks don't catch errors so always return them
        return e as Error;
      }
    }
  }).catch((e) => e as Error);
  if (error) {
    const message = (error as Error).message;
    showToast(
      "error",
      `${strings.backupFailed()}: ${
        message?.includes("ENOSPC") ? strings.notEnoughStorageSpace() : message
      }`
    );
    console.error(error);
  } else {
    const backupDirectory = useSettingStore.getState().backupStorageLocation;
    showToast(
      "success",
      IS_DESKTOP_APP
        ? `${strings.backupSavedAt(path.join(backupDirectory, filePath))}`
        : strings.backupSuccess()
    );
    await useSettingStore.getState().refreshBackupTime();
    return true;
  }
  return false;
}

async function* backupToZipFiles(
  options: {
    encrypt?: boolean;
    mode?: "full" | "partial";
    background?: boolean;
  },
  report: ProgressReportCallback
): AsyncGenerator<ZipFile> {
  const { encrypt, mode, background } = options;
  const encoder = new TextEncoder();
  for await (const output of db.backup.export({
    type: "web",
    encrypt,
    mode
  })) {
    if (output.type === "file") {
      const file = output;
      report({
        text: background
          ? strings.creatingBackupNamed(file.path)
          : strings.savingFile(file.path)
      });
      yield {
        path: file.path,
        data: encoder.encode(file.data)
      };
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
      yield {
        path: output.path,
        data: handle.readable
      };
    }
  }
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

export async function restoreBackupFile(backupFile: File) {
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
          message: strings.loginToRestoreAttachmentsDesc(),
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

        // all files are restored or none
        await db.transaction(async (tx) => {
          for (const entry of entries) {
            const backup = JSON.parse(await entry.text());
            if (backup.encrypted) {
              if (!cachedPassword && !cachedKey) {
                const result = await BackupPasswordDialog.show({
                  validate: async ({ password, key: encryptionKey }) => {
                    if (!password && !encryptionKey) return false;
                    const skipped = await tx.backup?.import(backup, {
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
                if (!result) throw new Error(strings.failedToDecryptBackup());
              } else
                (
                  await tx.backup?.import(backup, {
                    password: cachedPassword,
                    encryptionKey: cachedKey,
                    attachmentsKey
                  })
                )?.forEach((hash) => skippedAttachments.add(hash));
            } else {
              (await tx.backup?.import(backup, { attachmentsKey }))?.forEach(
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
          message: strings.failedToTakeBackupMessage(),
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
    title: strings.setAsHomepage(),
    isChecked: homepage?.id === id && homepage?.type === type,
    premium: !availability.isAllowed,
    onClick: withFeatureCheck(availability, async () => {
      if (homepage?.id === id && homepage?.type === type)
        useSettingStore.getState().setHomepage();
      else {
        useSettingStore.getState().setHomepage({ id, type });
      }
    }),
    icon: Home.path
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
