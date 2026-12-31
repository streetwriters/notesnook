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

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState
} from "react";
import { Flex, Text } from "@theme-ui/components";
import { Button } from "@notesnook/ui";
import ContentToggle from "./content-toggle";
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

type DiffViewerProps = { session: ConflictedEditorSession | DiffEditorSession };
function DiffViewer(props: DiffViewerProps) {
  const { session } = props;

  const [selectedContent, setSelectedContent] = useState(-1);
  const [content, setContent] = useState(session.content);
  const [conflictedContent, setConflictedContent] = useState(
    content?.conflicted
  );

  useEffect(() => {
    setContent(session.content);
    setConflictedContent(session.content?.conflicted);
  }, [session.content]);

  const onResolveContent = useCallback(
    (saveCopy: boolean) => {
      if (!conflictedContent) return;

      const toKeep =
        selectedContent === 1 ? session.content?.conflicted : session.content;
      const toCopy =
        selectedContent === 1 ? session.content : session.content?.conflicted;
      if (!toKeep) return;
      resolveConflict({
        note: session.note,
        toKeep,
        toCopy: saveCopy ? toCopy : undefined,
        toKeepDateEdited: toKeep.dateEdited,
        dateResolved: conflictedContent.dateModified
      });
    },
    [conflictedContent, selectedContent, session.content, session.note]
  );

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
      session.type === "diff" &&
      content &&
      conflictedContent &&
      !content.locked &&
      !conflictedContent.locked
        ? splitDiff(content.data, conflictedContent.data)
        : undefined,
    [session.type, content, conflictedContent]
  );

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
          textDecoration: "none"
        },
        "del.diffdel, del.diffmod": {
          bg: "background-error",
          color: "paragraph-error",
          textDecoration: "line-through"
        }
      }}
    >
      {titles ? null : (
        <Text
          variant="heading"
          sx={{
            variant: "text.truncate",
            flexShrink: 0,
            textAlign: "center",
            paddingTop: 10
          }}
        >
          {session.note.title}
        </Text>
      )}
      <Flex mt={1} sx={{ alignSelf: "center", justifySelf: "center" }}>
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
              mr={2}
            >
              {strings.restoreThisVersion()}
            </Button>
            {!content || !conflictedContent ? null : (
              <Button
                variant="new_secondary"
                onClick={async () => {
                  const { closeTabs, openSession } = useEditorStore.getState();

                  const noteId = await createCopy(
                    session.note,
                    content,
                    session.oldTitle
                  );

                  closeTabs(session.id);

                  await notesStore.refresh();
                  await openSession(noteId);
                }}
                mr={2}
              >
                {strings.saveACopy()}
              </Button>
            )}
            <Button
              variant="new_error_bordered"
              onClick={() => {
                const { openSession } = useEditorStore.getState();
                openSession(session.note.id, { force: true });
              }}
            >
              {strings.close()}
            </Button>
          </>
        ) : null}
      </Flex>
      {!conflictedContent || !content ? (
        <Text
          variant="body"
          sx={{
            px: 2,
            py: 1,
            my: 1,
            borderTop: "1px solid var(--border)"
          }}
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
            <Flex
              className="firstEditor"
              data-test-id="first-editor"
              sx={{
                flex: "1 1 auto",
                flexDirection: "column",
                width: ["100%", "100%", "50%"],
                height: ["50%", "50%", "100%"]
              }}
            >
              {content.locked ? (
                <UnlockView
                  title={getFormattedDate(content.dateEdited)}
                  subtitle={strings.enterPasswordToUnlockVersion()}
                  buttonTitle={strings.unlock()}
                  unlock={async (password) => {
                    const decryptedContent = await db.vault.decryptContent(
                      content,
                      password
                    );
                    setContent({
                      ...content,
                      ...decryptedContent,
                      locked: false
                    });
                  }}
                />
              ) : (
                <>
                  <ContentToggle
                    label={
                      session.type === "diff"
                        ? strings.olderVersion()
                        : strings.currentNote()
                    }
                    readonly={session.type === "diff"}
                    dateEdited={content.dateEdited}
                    isSelected={selectedContent === 0}
                    isOtherSelected={selectedContent === 1}
                    onToggle={() =>
                      setSelectedContent((s) => (s === 0 ? -1 : 0))
                    }
                    resolveConflict={onResolveContent}
                    sx={{
                      borderStyle: "solid",
                      borderWidth: 0,
                      borderBottomWidth: 1,
                      borderColor: "border",
                      px: 2,
                      pb: 1
                    }}
                  />

                  <ScrollSyncPane>
                    <Flex
                      sx={{
                        px: 2,
                        flexDirection: "column",
                        overflowY: "auto",
                        flex: 1,
                        borderStyle: "solid",
                        borderWidth: 0,
                        borderRightWidth: [0, 0, 1],
                        borderBottomWidth: [1, 1, 0],
                        borderColor: "border"
                      }}
                    >
                      {titles ? <VersionTitle html={titles.older} /> : null}
                      <Editor
                        id={content.id}
                        content={() => versions?.older ?? content.data}
                        session={session}
                        nonce={content.dateEdited}
                        options={{ readonly: true, headless: true }}
                      />
                    </Flex>
                  </ScrollSyncPane>
                </>
              )}
            </Flex>
            <Flex
              className="secondEditor"
              data-test-id="second-editor"
              sx={{
                flex: "1 1 auto",
                flexDirection: "column",
                width: ["100%", "100%", "50%"],
                height: ["50%", "50%", "100%"],
                borderLeft: conflictedContent?.locked
                  ? "1px solid var(--border)"
                  : "none"
              }}
            >
              {conflictedContent.locked ? (
                <UnlockView
                  title={getFormattedDate(conflictedContent.dateEdited)}
                  subtitle={strings.enterPasswordToUnlockVersion()}
                  buttonTitle={strings.unlock()}
                  unlock={async (password) => {
                    const decryptedContent = await db.vault.decryptContent(
                      conflictedContent,
                      password
                    );
                    setConflictedContent({
                      ...conflictedContent,
                      ...decryptedContent,
                      locked: false
                    });
                  }}
                />
              ) : (
                <>
                  <ContentToggle
                    readonly={session.type === "diff"}
                    resolveConflict={onResolveContent}
                    label={
                      session.type === "diff"
                        ? strings.currentNote()
                        : strings.incomingNote()
                    }
                    isSelected={selectedContent === 1}
                    isOtherSelected={selectedContent === 0}
                    dateEdited={conflictedContent.dateEdited}
                    onToggle={() =>
                      setSelectedContent((s) => (s === 1 ? -1 : 1))
                    }
                    sx={{
                      alignItems: "flex-end",
                      borderStyle: "solid",
                      borderWidth: 0,
                      borderBottomWidth: 1,
                      borderColor: "border",
                      px: 2,
                      pb: 1,
                      pt: [1, 1, 0]
                    }}
                  />
                  <ScrollSyncPane>
                    <Flex
                      sx={{ px: 2, flexDirection: "column", overflow: "auto" }}
                    >
                      {titles ? <VersionTitle html={titles.current} /> : null}
                      <Editor
                        id={`${conflictedContent.id}-conflicted`}
                        session={session}
                        content={() =>
                          versions
                            ? versions.current
                            : content.locked
                            ? conflictedContent.data
                            : diff(content.data, conflictedContent.data)
                        }
                        nonce={conflictedContent.dateEdited}
                        options={{ readonly: true, headless: true }}
                      />
                    </Flex>
                  </ScrollSyncPane>
                </>
              )}
            </Flex>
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
      sx={{ flexShrink: 0, pt: "spacing4", overflowWrap: "anywhere" }}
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
    const contentId = await db.content.add({
      locked: true,
      data: content.data,
      type: content.type,
      noteId: note.id
    });
    return await db.notes.add({
      contentId,
      title: title || note.title + " (COPY)"
    });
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
