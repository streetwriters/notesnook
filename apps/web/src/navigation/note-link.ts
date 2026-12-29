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
import { db } from "../common/db";
import { EditorSession, useEditorStore } from "../stores/editor-store";
import { useStore as useAppStore } from "../stores/app-store";
import { showToast } from "../utils/toast";

type Direction = "back" | "forward";
type SessionMatcher = (session: EditorSession) => boolean;
declare global {
  interface Window {
    navigation?: {
      currentEntry: NavigationHistoryEntry | null;
      addEventListener(
        type: "currententrychange",
        listener: (e: {
          navigationType: string;
          from: NavigationHistoryEntry | null;
        }) => void
      ): void;
    };
  }
}

const SYNC_START_TIMEOUT = 15 * 1000;
let lastLink = 0;
let restoring = false;
let restoreQueue = Promise.resolve();
let lastSessionId: string | undefined;
let direction: Direction | undefined;

export function initNoteLinks() {
  lastSessionId = useEditorStore.getState().getActiveTab()?.sessionId;
  useEditorStore.subscribe(
    (state) =>
      `${state.getActiveTab()?.sessionId}:${state.getActiveNote()?.id}`,
    () => {
      lastLink++;
      onActiveSessionChange();
    }
  );
  // popstate doesn't say whether the user went back or forward
  window.navigation?.addEventListener("currententrychange", (e) => {
    const index = window.navigation?.currentEntry?.index;
    if (e.navigationType === "traverse" && e.from && index !== undefined)
      direction = e.from.index > index ? "back" : "forward";
  });
  window.addEventListener("popstate", () => {
    const popDirection = direction;
    direction = undefined;
    queueRestore(popDirection);
  });

  const type = getNavigationType();
  const noteId = type === "reload" ? undefined : getUrlNoteId();
  if (!noteId) syncNoteParam();
  else if (type === "back_forward") queueRestore();
  else openNoteFromLink(noteId);
  return noteId;
}

function onActiveSessionChange(settled = false) {
  const editor = useEditorStore.getState();
  const tab = editor.getActiveTab();
  // skip in-between states: a closed tab that is still active (the store
  // focuses the next tab in the same task), or a tab opened for a note that
  // hasn't loaded yet
  if (!tab && !settled)
    return queueMicrotask(() => onActiveSessionChange(true));
  if (tab && !editor.getSession(tab.sessionId)) return;
  const sessionChanged = tab?.sessionId !== lastSessionId;
  lastSessionId = tab?.sessionId;
  syncNoteParam(sessionChanged && !restoring);
}

function getNavigationType() {
  const [entry] = performance.getEntriesByType("navigation");
  return (entry as PerformanceNavigationTiming | undefined)?.type;
}

function getUrlNoteId() {
  return new URLSearchParams(window.location.search).get("note") || undefined;
}

function queueRestore(direction?: Direction) {
  restoreQueue = restoreQueue.then(() => restoreFromUrl(direction));
}

async function restoreFromUrl(direction?: Direction) {
  const noteId = getUrlNoteId();
  if (noteId === getActiveNoteId()) return;

  const link = ++lastLink;
  restoring = true;
  try {
    const editor = useEditorStore.getState();
    if (!noteId) {
      if (!activateTab(isEmpty) && !(await stepTabHistory(isEmpty, direction)))
        editor.addTab();
      return;
    }
    const note = await findNote(noteId);
    if (!note) showNotFound();
    else if (
      link === lastLink &&
      !activateTab(isNoteEditor(noteId)) &&
      !(await stepTabHistory(hasNote(noteId), direction))
    )
      await editor.openSession(note, { openInNewTab: true });
  } catch (e) {
    console.error(e);
  } finally {
    restoring = false;
    syncNoteParam();
  }
}

async function openNoteFromLink(noteId: string) {
  const link = ++lastLink;
  try {
    if (await openNote(noteId, link)) return;
    if (useAppStore.getState().isSyncEnabled && (await db.user.getUser())) {
      syncNoteParam();
      await waitForNextSync();
      if (link !== lastLink || (await openNote(noteId, link))) return;
    }
    showNotFound();
  } finally {
    if (link === lastLink) syncNoteParam();
  }
}

async function openNote(noteId: string, link: number) {
  const note = await findNote(noteId);
  if (!note) return false;
  if (link === lastLink && !activateTab(isNoteEditor(noteId)))
    await useEditorStore.getState().openSession(note, { openInNewTab: true });
  return true;
}

async function findNote(noteId: string) {
  return (await db.notes.note(noteId)) || (await db.notes.trashed(noteId));
}

const isEmpty: SessionMatcher = (session) => session.type === "new";
const hasNote =
  (noteId: string): SessionMatcher =>
  (session) =>
    "note" in session && session.note.id === noteId;
const isNoteEditor =
  (noteId: string): SessionMatcher =>
  (session) =>
    session.type !== "diff" && hasNote(noteId)(session);

function sessionMatches(
  sessionId: string | undefined,
  matches: SessionMatcher
) {
  const session = sessionId && useEditorStore.getState().getSession(sessionId);
  return !!session && matches(session);
}

function activateTab(matches: SessionMatcher) {
  const editor = useEditorStore.getState();
  const tabs = editor.tabs.filter((tab) =>
    sessionMatches(tab.sessionId, matches)
  );
  const tab = tabs.find((tab) => tab.id === editor.activeTabId) || tabs[0];
  if (tab) editor.activateSession(tab.sessionId);
  return !!tab;
}

async function stepTabHistory(matches: SessionMatcher, direction?: Direction) {
  const editor = useEditorStore.getState();
  const tab = editor.getActiveTab();
  const history = tab && !tab.pinned && editor.tabHistory[tab.id];
  if (!history) return false;
  const back = sessionMatches(history.backStack.at(-2), matches);
  const forward = sessionMatches(history.forwardStack.at(-1), matches);
  if (forward && (direction === "forward" || !back)) await editor.goForward();
  else if (back) await editor.goBack();
  else return false;
  return true;
}

function showNotFound() {
  showToast(
    "error",
    "This note doesn't exist or hasn't been synced to this device."
  );
}

function waitForNextSync() {
  return new Promise<void>((resolve) => {
    const timeout = setTimeout(() => {
      if (!useAppStore.getState().isSyncing()) done();
    }, SYNC_START_TIMEOUT);
    const unsubscribe = useAppStore.subscribe(
      (state) => state.isSyncing(),
      (syncing) => {
        if (!syncing) done();
      }
    );
    function done() {
      clearTimeout(timeout);
      unsubscribe();
      resolve();
    }
  });
}

function getActiveNoteId() {
  return useEditorStore.getState().getActiveNote()?.id;
}

function syncNoteParam(push = false) {
  const url = new URL(window.location.href);
  const noteId = getActiveNoteId();
  if (noteId) url.searchParams.set("note", noteId);
  else url.searchParams.delete("note");
  if (url.href === window.location.href) return;
  if (push) window.history.pushState(null, "", url);
  else window.history.replaceState(window.history.state, "", url);
}
