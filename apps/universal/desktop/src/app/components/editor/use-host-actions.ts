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

import { useEffect, useMemo } from "react";
import { files, shell } from "@platform";
import { db } from "../../common/db";
import { handleInternalLink } from "../../common";
import { parseInternalLink } from "@notesnook/core";
import { saveAttachment } from "../../common/attachments";
import {
  attachPickedFiles,
  canAttach,
  pickAndAttach,
  pickInternalLink,
  previewAttachment
} from "./attachment-actions";
import { decryptAttachmentToTempFile } from "./attachment-temp";
import { removeTempFile } from "../../common/fs";
import { showToast } from "../../utils/toast";
import { writeToClipboard } from "../../utils/clipboard";
import {
  createEditorHostActions,
  type DesktopEditorHost,
  type HostActionDeps
} from "./host-actions";

function appDeps(sessionId: string): HostActionDeps {
  return {
    openInternalLink(url, openInNewTab) {
      if (!parseInternalLink(url)) return false;
      void handleInternalLink(url, openInNewTab);
      return true;
    },
    openUrl: (url) => shell.openUrl(url),
    openPath: (path) => shell.openPath(path),
    saveAttachment,
    previewAttachment: (attachment) => previewAttachment(sessionId, attachment),
    canAttach,
    pickAndAttach: (mime) => pickAndAttach(sessionId, mime),
    attachFiles: (files) => attachPickedFiles(sessionId, files),
    pickInternalLink,
    async lookupLink(url) {
      const link = parseInternalLink(url);
      if (!link) return;
      switch (link.type) {
        case "note":
        case "notebook":
        case "tag": {
          const table =
            link.type === "note"
              ? "notes"
              : link.type === "notebook"
              ? "notebooks"
              : "tags";
          const item = await db
            .sql()
            .selectFrom(table)
            .where("id", "=", link.id)
            .select("title")
            .executeTakeFirst();
          return { type: link.type, title: item?.title || "" };
        }
        case "color": {
          const color = await db
            .sql()
            .selectFrom("colors")
            .where("id", "=", link.id)
            .select(["title", "colorCode"])
            .executeTakeFirst();
          return {
            type: "color",
            title: color?.title || "",
            metadata: { colorCode: color?.colorCode || "" }
          };
        }
      }
    },
    writeToClipboard: (text, html) =>
      writeToClipboard({
        "text/plain": text,
        ...(html ? { "text/html": html } : {})
      }),
    async saveTextFile(filename, text) {
      let file: Awaited<ReturnType<typeof files.create>>;
      try {
        file = await files.create(filename);
      } catch (e) {
        // Only a dismissed save dialog is a cancel; any other failure
        // (permissions, a full disk) must reach the user.
        if (e instanceof Error && e.message === "No file was selected")
          return false;
        throw e;
      }
      try {
        await file.write(new TextEncoder().encode(text));
        await file.close();
        return true;
      } catch (e) {
        await file.abort();
        throw e;
      }
    },
    decryptAttachmentToTempFile,
    removeTempFile,
    onError: (message) => showToast("error", message)
  };
}

/**
 * The editor's host actions for one session: what the editor UI calls to open
 * a link, preview or download an attachment, pick files or paste them, and
 * what the native editor calls to get a decrypted file path. Temporary files
 * are deleted when the session's editor goes away.
 */
export function useEditorHostActions(sessionId: string): DesktopEditorHost {
  const host = useMemo(
    () => createEditorHostActions(appDeps(sessionId)),
    [sessionId]
  );
  useEffect(() => () => void host.dispose(), [host]);
  return host;
}
