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

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Flex, Text } from "@theme-ui/components";
import { Button } from "@notesnook/ui";
import { VersionHeader } from "./version-header";
import { store as notesStore } from "../../stores/note-store";
import { db } from "../../common/db";
import {
  ConflictedEditorSession,
  DiffEditorSession,
  useEditorStore
} from "../../stores/editor-store";
import { ScrollSync, ScrollSyncPane } from "react-scroll-sync";
import { Editor } from "../editor";
import { ContentItem, Note } from "@notesnook/core";
import { UnlockView } from "../unlock";
import { getFormattedDate } from "@notesnook/common";
import { diff } from "diffblazer";
import { strings } from "@notesnook/intl";
import { escapeUTF8 } from "entities";
import { alpha } from "@theme-ui/color";
import { ConfirmDialog } from "../../dialogs/confirm";
import { showToast } from "../../utils/toast";

type DiffViewerProps = { session: ConflictedEditorSession | DiffEditorSession };
function DiffViewer(props: DiffViewerProps) {
  const { session } = props;
  const isConflict = session.type === "conflicted";

  const [content, setContent] = useState(session.content);
  const [conflictedContent, setConflictedContent] = useState(
    content?.conflicted
  );

  useEffect(() => {
    setContent(session.content);
    setConflictedContent(session.content?.conflicted);
  }, [session.content]);

  useLayoutEffect(() => {
    setConflictedContent((c) => {
      if (c?.dateEdited === session.content?.conflicted?.dateEdited) return c;
      return session.content?.conflicted;
    });
  }, [session]);

  const titles = useMemo(
    () =>
      session.type === "diff"
        ? splitDiff(
            escapeUTF8(session.oldTitle || session.note.title),
            escapeUTF8(session.note.title)
          )
        : undefined,
    [session]
  );
  const versions = useMemo(
    () =>
      content &&
      conflictedContent &&
      !content.locked &&
      !conflictedContent.locked
        ? splitDiff(content.data, conflictedContent.data)
        : undefined,
    [content, conflictedContent]
  );

  const resolve = async (keep: "this" | "other" | "both") => {
    const thisDevice = session.content;
    const otherDevice = session.content?.conflicted;
    if (!thisDevice || !otherDevice) return;

    if (keep !== "both") {
      const confirmed = await ConfirmDialog.show({
        title: "Keep this version?",
        subtitle:
          keep === "this"
            ? "The version from your other device will be deleted. This action is IRREVERSIBLE."
            : "The version from this device will be deleted. This action is IRREVERSIBLE.",
        positiveButtonText: strings.keepThisVersion(),
        negativeButtonText: strings.cancel()
      });
      if (!confirmed) return;
    }

    const toKeep = keep === "other" ? otherDevice : thisDevice;
    await resolveConflict({
      note: session.note,
      toKeep,
      toCopy: keep === "both" ? otherDevice : undefined,
      toKeepDateEdited: toKeep.dateEdited,
      dateResolved: otherDevice.dateModified
    });

    showToast(
      "success",
      keep === "both"
        ? "Kept both versions as separate notes!"
        : keep === "this"
        ? "Kept the version from this device!"
        : "Kept the version from the other device!"
    );
  };

  const panes =
    content && conflictedContent
      ? [
          {
            id: content.id,
            testId: "first-editor",
            className: "firstEditor",
            version: content,
            onUnlock: setContent,
            html: versions?.older,
            titleHtml: titles?.older,
            label: strings.olderVersion(),
            device: "This device",
            isNewer: content.dateEdited > conflictedContent.dateEdited,
            onKeep: () => resolve("this")
          },
          {
            id: `${conflictedContent.id}-conflicted`,
            testId: "second-editor",
            className: "secondEditor",
            version: conflictedContent,
            onUnlock: setConflictedContent,
            html: versions?.current,
            titleHtml: titles?.current,
            label: strings.currentNote(),
            device: "Other device",
            isNewer: conflictedContent.dateEdited > content.dateEdited,
            onKeep: () => resolve("other")
          }
        ]
      : undefined;

  return (
    <Flex
      ref={(el) => {
        if (el) el.classList.add("active");
      }}
      className="diffviewer"
      data-test-id="diff-viewer"
      sx={{
        flex: "1 1 auto",
        flexDirection: "column",
        width: "100%",
        overflow: "hidden",
        "ins.diffins, ins.diffmod, ins.mod": {
          bg: alpha("accent", 0.15),
          textDecoration: "none",
          ...(isConflict ? { color: "heading" } : {})
        },
        "del.diffdel, del.diffmod": {
          bg: "background-error",
          color: "paragraph-error",
          textDecoration: "line-through"
        },
        ...(isConflict
          ? {
              ".ProseMirror, .ProseMirror > :not(* + *)": {
                mt: "0px !important"
              },
              "ins.diffins, ins.diffmod, del.diffdel, del.diffmod": {
                px: "2px",
                borderRadius: "radius0"
              }
            }
          : {})
      }}
    >
      <Flex
        sx={{
          flexShrink: 0,
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: ["wrap", "wrap", "nowrap"],
          gap: "spacing6",
          px: isConflict ? "spacing8" : "spacing7",
          py: "spacing7",
          borderBottom: "1px solid var(--border)"
        }}
      >
        <Flex sx={{ flexDirection: "column", gap: "spacing3", minWidth: 0 }}>
          <Text
            variant="heading"
            sx={{
              variant: "text.truncate",
              fontSize: "title",
              fontWeight: 600,
              color: "heading"
            }}
          >
            {isConflict ? session.note.title : "Compare versions"}
          </Text>
          <Text variant="body" sx={{ fontSize: "body", color: "paragraph" }}>
            {!isConflict
              ? "Review what changed before restoring this version."
              : versions
              ? "This note was changed on two devices. Keep one version, or keep both as separate notes."
              : "This note was changed on two devices. Unlock both versions to compare them."}
          </Text>
        </Flex>
        <Flex sx={{ gap: "spacing4", flexShrink: 0 }}>
          {session.type === "diff" ? (
            <>
              <Button
                variant="new_accent"
                data-test-id="restore-session"
                onClick={async () => {
                  const { closeTabs, openSession, getSessionsForNote } =
                    useEditorStore.getState();

                  await db.noteHistory.restore(session.historySessionId);

                  closeTabs(
                    session.id,
                    ...getSessionsForNote(session.note.id).map((s) => s.id)
                  );

                  await notesStore.refresh();
                  await openSession(session.note.id, { force: true });
                }}
              >
                {strings.restoreThisVersion()}
              </Button>
              {!content || !conflictedContent ? null : (
                <Button
                  variant="new_secondary"
                  onClick={async () => {
                    const { closeTabs, openSession } =
                      useEditorStore.getState();

                    const noteId = await createCopy(
                      session.note,
                      content,
                      session.oldTitle
                    );

                    closeTabs(session.id);

                    await notesStore.refresh();
                    await openSession(noteId);
                  }}
                >
                  {strings.saveACopy()}
                </Button>
              )}
            </>
          ) : (
            <Button
              variant="new_bordered"
              data-test-id="keep-both"
              disabled={!versions}
              onClick={() => resolve("both")}
            >
              Keep both
            </Button>
          )}
        </Flex>
      </Flex>
      {!panes ? (
        <Text
          variant="body"
          sx={{ px: isConflict ? "spacing8" : "spacing7", py: "spacing7" }}
        >
          {strings.noContent()}
        </Text>
      ) : (
        <ScrollSync>
          <Flex
            sx={{
              flex: "1 1 auto",
              flexDirection: ["column", "column", "row"],
              overflow: "hidden"
            }}
          >
            {panes.map((pane, index) => (
              <Flex
                key={pane.testId}
                className={pane.className}
                data-test-id={pane.testId}
                sx={{
                  flex: "1 1 0",
                  flexDirection: "column",
                  minWidth: 0,
                  minHeight: 0,
                  ...(index > 0
                    ? {
                        borderLeft: ["none", "none", "1px solid var(--border)"],
                        borderTop: ["1px solid var(--border)", null, "none"]
                      }
                    : {})
                }}
              >
                {isConflict ? (
                  <VersionHeader
                    title={pane.device}
                    isNewer={pane.isNewer}
                    dateEdited={pane.version.dateEdited}
                    onKeep={versions ? pane.onKeep : undefined}
                  />
                ) : (
                  <Text
                    sx={{
                      flexShrink: 0,
                      px: "spacing8",
                      pt: "spacing7",
                      fontSize: "caption",
                      color: "paragraph-secondary"
                    }}
                  >
                    {pane.label} | {getFormattedDate(pane.version.dateEdited)}
                  </Text>
                )}
                {pane.version.locked ? (
                  <UnlockView
                    title="Version locked"
                    subtitle={strings.enterPasswordToUnlockVersion()}
                    buttonTitle={strings.unlock()}
                    unlock={async (password) => {
                      if (!pane.version.locked) return;
                      const decryptedContent = await db.vault.decryptContent(
                        pane.version,
                        password
                      );
                      pane.onUnlock({
                        ...pane.version,
                        ...decryptedContent,
                        locked: false
                      });
                    }}
                  />
                ) : (
                  <ScrollSyncPane>
                    <Flex
                      sx={{
                        flex: 1,
                        flexDirection: "column",
                        overflowY: "auto",
                        px: "spacing8",
                        pt: isConflict ? "spacing7" : "spacing6",
                        pb: "spacing7"
                      }}
                    >
                      {pane.titleHtml ? (
                        <VersionTitle html={pane.titleHtml} />
                      ) : null}
                      <Editor
                        id={pane.id}
                        session={session}
                        content={() =>
                          pane.html ??
                          (pane.version.locked ? "" : pane.version.data)
                        }
                        nonce={pane.version.dateEdited}
                        options={{ readonly: true, headless: true }}
                      />
                    </Flex>
                  </ScrollSyncPane>
                )}
              </Flex>
            ))}
          </Flex>
        </ScrollSync>
      )}
    </Flex>
  );
}

export default DiffViewer;

function VersionTitle({ html }: { html: string }) {
  return (
    <Text
      variant="heading"
      sx={{
        flexShrink: 0,
        overflowWrap: "anywhere",
        fontSize: "title",
        fontWeight: 600,
        color: "heading"
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/**
 * Shows removed text only in the older version and added text only in
 * the current one.
 */
function splitDiff(older: string, current: string) {
  const html = diff(older, current);
  return {
    older: removeChanges(html, "ins.diffins, ins.diffmod", "ins.mod"),
    current: removeChanges(html, "del.diffdel, del.diffmod")
  };
}

function removeChanges(html: string, removed: string, unwrapped?: string) {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  for (const element of body.querySelectorAll(removed)) {
    let parent = element.parentElement;
    element.remove();
    // a block that only had the removed change would show as an empty line
    while (
      parent?.matches("p, li, ul, ol, h1, h2, h3, h4, h5, h6, blockquote") &&
      !parent.hasChildNodes()
    ) {
      const empty = parent;
      parent = parent.parentElement;
      empty.remove();
    }
  }
  if (unwrapped)
    for (const element of body.querySelectorAll(unwrapped))
      element.replaceWith(...element.childNodes);
  return body.innerHTML;
}

async function resolveConflict({
  note,
  toKeep,
  toCopy,
  toKeepDateEdited,
  dateResolved
}: {
  note: Note;
  toKeep: ContentItem;
  toCopy?: ContentItem;
  toKeepDateEdited: number;
  dateResolved?: number;
}) {
  await db.content.add({
    id: note.contentId,
    dateResolved,
    sessionId: `${Date.now()}`,
    ...(toKeep.locked
      ? { data: toKeep.data, locked: true }
      : { data: toKeep.data, locked: false })
  });

  await db.notes.add({
    id: note.id,
    dateEdited: toKeepDateEdited,
    conflicted: false
  });

  if (toCopy) {
    await createCopy(note, toCopy);
  }

  await notesStore.refresh();
}

async function createCopy(note: Note, content: ContentItem, title?: string) {
  if (content.locked) {
    const noteId = await db.notes.add({
      title: title || note.title + " (COPY)"
    });
    // using the original note's id here would overwrite its content
    const contentId = await db.content.add({
      locked: true,
      data: content.data,
      type: content.type,
      noteId
    });
    await db.notes.add({ id: noteId, contentId });

    const vault = await db.vaults.default();
    if (vault) await db.relations.add(vault, { id: noteId, type: "note" });
    return noteId;
  } else {
    return await db.notes.add({
      content: {
        type: "tiptap",
        data: content.data
      },
      title: title || note.title + " (COPY)"
    });
  }
}
