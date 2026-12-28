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

import { DrawingScene } from "./types.js";

export const DRAWING_SCENE_VERSION = 1;

export function emptyScene(): DrawingScene {
  return { version: DRAWING_SCENE_VERSION, elements: [], appState: {} };
}

export function jsonToBase64(json: string): string {
  return btoa(unescape(encodeURIComponent(json)));
}

export function sceneToBase64(scene: DrawingScene): string {
  return jsonToBase64(JSON.stringify(scene));
}

export function base64ToJson(base64: string | null | undefined): string | null {
  if (!base64) return null;
  try {
    return decodeURIComponent(escape(atob(base64)));
  } catch {
    return null;
  }
}

export function base64ToScene(
  base64: string | null | undefined
): DrawingScene | null {
  const json = base64ToJson(base64);
  if (!json) return null;
  try {
    const scene = JSON.parse(json) as DrawingScene;
    if (!scene || !Array.isArray(scene.elements)) return null;
    return scene;
  } catch {
    return null;
  }
}

export function svgToBase64(svg: string): string {
  return jsonToBase64(svg);
}

export function previewToSrc(
  preview: string | null | undefined
): string | null {
  if (!preview) return null;
  return `data:image/svg+xml;base64,${preview}`;
}

/**
 * Decoded SVG markup of the preview, for inline rendering (so CSS can reach
 * into the SVG, e.g. to exclude embedded images from the dark-mode filter).
 */
export function previewToSvgMarkup(
  preview: string | null | undefined
): string | null {
  const json = base64ToJson(preview);
  if (!json || !json.trim().startsWith("<svg")) return null;
  return json;
}

/**
 * Initial data for the Excalidraw editor. `files` must be passed along,
 * otherwise embedded images lose their data on re-open.
 */
export function sceneToInitialData(scene: DrawingScene) {
  return {
    elements: scene.elements,
    appState: scene.appState,
    files: scene.files,
    scrollToContent: true
  };
}

/** background color used for the exported SVG (white, per product decision) */
export const EXPORT_BACKGROUND_COLOR = "#ffffff";

/**
 * Soft size caps: drawings live inline (base64) in the note content, so very
 * large scenes bloat note size & sync. The preview is dropped first; the scene
 * itself is always kept (data loss is worse than a big note).
 */
export const MAX_DRAWING_PREVIEW_BYTES = 2 * 1024 * 1024;
export const MAX_DRAWING_SCENE_BYTES = 5 * 1024 * 1024;

export function fitPreview(previewBase64: string): string | null {
  return previewBase64.length > MAX_DRAWING_PREVIEW_BYTES
    ? null
    : previewBase64;
}

/**
 * Rough size estimate (bytes) of a scene while editing: serialized elements
 * plus embedded file payloads. Used for the live "too large" warning.
 */
export function estimateSceneSize(
  elements: unknown,
  appState: unknown,
  files: unknown
): number {
  let size = 0;
  try {
    size += JSON.stringify(elements || []).length;
    size += JSON.stringify(appState || {}).length;
    const fileMap = (files || {}) as Record<
      string,
      { dataURL?: string } | undefined
    >;
    for (const key in fileMap) {
      const dataURL = fileMap[key]?.dataURL;
      if (dataURL) size += dataURL.length;
    }
  } catch {
    // ignore estimation errors
  }
  return size;
}

/** appState for the editing session: transparent canvas so the app/editor
 * background (text area color) shows through */
export function editingAppState(appState: Record<string, unknown> | undefined) {
  return { ...(appState || {}), viewBackgroundColor: "transparent" };
}

/** appState for saving/export: plain white canvas background */
export function exportAppState(appState: Record<string, unknown> | undefined) {
  return { ...(appState || {}), viewBackgroundColor: EXPORT_BACKGROUND_COLOR };
}

/** true when the surrounding app is in focus/zen mode (web/desktop set an
 * `app-focus-mode` class on the root element) */
export function isFocusModeActive(): boolean {
  if (typeof document === "undefined") return false;
  return !!document.querySelector(".app-focus-mode");
}

// transient flag: a freshly inserted (empty) drawing block should open the
// editor immediately; never persisted, consumed once by the node view
let autoOpenRequested = false;
export function requestAutoOpen() {
  autoOpenRequested = true;
}
export function consumeAutoOpenRequest() {
  const requested = autoOpenRequested;
  autoOpenRequested = false;
  return requested;
}
