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

import { logger } from "./logger";

export function editorDebug(message: string, extras?: Record<string, unknown>) {
  try {
    logger.info(`[editor-debug] ${message}`, extras);
  } catch (e) {
    console.error(e);
  }
}

const SAFE_STRING_KEYS = new Set([
  "id",
  "type",
  "tabId",
  "sessionId",
  "noteId",
  "contentId",
  "activeBlockId",
  "activeSearchResultId",
  "color",
  "historySessionId"
]);

export function debugStack(stack: string | undefined, skip = 0, depth = 8) {
  return (stack || "")
    .split("\n")
    .slice(skip, skip + depth)
    .map((line) =>
      line
        .trim()
        .replace(/^at /, "")
        .replace(
          /(?:[a-z-]+:\/\/)?[^\s()]*[\\/]([^\\/\s()?]+)(?:\?[^\s():]*)?/gi,
          "$1"
        )
    )
    .join(" <- ");
}

export function debugCaller(skip = 2, depth = 8) {
  return debugStack(new Error().stack, skip, depth);
}

export function debugPartial(partial: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(partial).map(([key, value]) => [
      key,
      key === "note"
        ? debugNote(value)
        : key === "content"
        ? debugContent(value)
        : typeof value === "string"
        ? SAFE_STRING_KEYS.has(key)
          ? value
          : `string(${value.length})`
        : typeof value === "object"
        ? debugKeys(value)
        : value
    ])
  );
}

export function debugValue(value: unknown) {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (typeof value === "object")
    return `object(${Object.keys(value as object)
      .sort()
      .join(",")})`;
  if (typeof value === "string")
    return value.length <= 10
      ? `string(${value.length}):${value}`
      : `string(${value.length})`;
  return `${typeof value}:${String(value)}`;
}

export function debugKeys(value: unknown) {
  if (!value || typeof value !== "object") return debugValue(value);
  return Object.keys(value).sort().join(",");
}

export function debugNote(note: any) {
  if (!note || typeof note !== "object") return debugValue(note);
  return {
    id: note.id,
    type: debugValue(note.type),
    itemType: note.itemType,
    contentId: note.contentId,
    readonly: debugValue(note.readonly),
    conflicted: debugValue(note.conflicted),
    locked: debugValue(note.locked),
    spellcheck: debugValue(note.spellcheck),
    localOnly: debugValue(note.localOnly),
    deleted: debugValue(note.deleted),
    synced: debugValue(note.synced),
    isGeneratedTitle: debugValue(note.isGeneratedTitle),
    titleLength:
      typeof note.title === "string"
        ? note.title.length
        : debugValue(note.title),
    headlineLength:
      typeof note.headline === "string"
        ? note.headline.length
        : debugValue(note.headline),
    dateCreated: note.dateCreated,
    dateEdited: note.dateEdited,
    dateModified: note.dateModified,
    expiryDate: debugValue(note.expiryDate),
    now: Date.now(),
    keys: debugKeys(note)
  };
}

export function debugContent(content: any) {
  if (!content || typeof content !== "object") return debugValue(content);
  const data = content.data;
  return {
    id: content.id,
    noteId: content.noteId,
    type: debugValue(content.type),
    locked: debugValue(content.locked),
    conflicted: debugValue(content.conflicted),
    conflictedDateEdited: content.conflicted?.dateEdited,
    conflictedDateModified: content.conflicted?.dateModified,
    dateResolved: debugValue(content.dateResolved),
    localOnly: debugValue(content.localOnly),
    deleted: debugValue(content.deleted),
    synced: debugValue(content.synced),
    dateCreated: content.dateCreated,
    dateEdited: content.dateEdited,
    dateModified: content.dateModified,
    now: Date.now(),
    dataType: typeof data,
    dataLength: typeof data === "string" ? data.length : debugValue(data),
    hasBlockIds:
      typeof data === "string" ? data.includes("data-block-id") : undefined,
    keys: debugKeys(content)
  };
}

export function debugSession(session: any) {
  if (!session || typeof session !== "object") return debugValue(session);
  return {
    id: session.id,
    type: session.type,
    tabId: session.tabId,
    nonce: session.nonce,
    locked: debugValue(session.locked),
    needsHydration: debugValue(session.needsHydration),
    historySessionId: session.sessionId,
    saveState: session.saveState,
    activeBlockId: session.activeBlockId,
    activeSearchResultId: session.activeSearchResultId,
    noteId: session.note?.id,
    contentId: session.note?.contentId,
    noteSpellcheck: debugValue(session.note?.spellcheck),
    noteReadonly: debugValue(session.note?.readonly),
    noteDateModified: session.note?.dateModified,
    contentLength:
      typeof session.content?.data === "string"
        ? session.content.data.length
        : debugValue(session.content?.data),
    contentLocked: debugValue(session.content?.locked),
    contentConflicted: debugValue(session.content?.conflicted)
  };
}
