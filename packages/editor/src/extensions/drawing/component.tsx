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

import { Box, Flex } from "@theme-ui/components";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ReactNodeViewProps } from "../react/index.js";
import { DrawingAttributes } from "./types.js";
import {
  base64ToScene,
  consumeAutoOpenRequest,
  editingAppState,
  emptyScene,
  exportAppState,
  jsonToBase64,
  fitPreview,
  isFocusModeActive,
  estimateSceneSize,
  MAX_DRAWING_SCENE_BYTES,
  previewToSvgMarkup,
  sceneToInitialData,
  svgToBase64
} from "./utils.js";
import { strings } from "@notesnook/intl";
import { useThemeEngineStore } from "@notesnook/theme";
import { useIsMobile } from "../../toolbar/stores/toolbar-store.js";

// Excalidraw (incl. its CSS/fonts) is lazy-loaded on first use so the main
// editor bundle stays lean; the CSS import bundles the fonts into the same
// lazy chunk.
type ExcalidrawModule = typeof import("@excalidraw/excalidraw");
let excalidrawPromise: Promise<ExcalidrawModule> | null = null;
function loadExcalidraw(): Promise<ExcalidrawModule> {
  if (!excalidrawPromise) {
    excalidrawPromise = Promise.all([
      import("@excalidraw/excalidraw"),
      import("@excalidraw/excalidraw/index.css")
    ]).then(([mod]) => mod);
  }
  return excalidrawPromise;
}

export function DrawingComponent(props: ReactNodeViewProps<DrawingAttributes>) {
  const { editor, node, selected, updateAttributes } = props;
  const theme = useThemeEngineStore((store) => store.theme);
  const isMobile = useIsMobile();
  const [editing, setEditing] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [tooLarge, setTooLarge] = useState(false);
  const lastSizeCheck = useRef(0);
  const [excalidraw, setExcalidraw] = useState<ExcalidrawModule | null>(null);
  const [initialData, setInitialData] = useState<unknown>(null);
  const sceneRef = useRef<{
    elements: unknown;
    appState: unknown;
    files: unknown;
  } | null>(null);

  const previewSvg = previewToSvgMarkup(node.attrs.preview);
  const isDark = theme?.colorScheme === "dark";

  const openEditor = useCallback(async () => {
    if (!editor.isEditable) return;
    // inherit zen mode from the text editor's focus mode
    setZenMode(isFocusModeActive());
    const scene = base64ToScene(node.attrs.drawing) || emptyScene();
    // canvas background matches the editor's text background while editing
    setInitialData({
      ...sceneToInitialData(scene),
      appState: editingAppState(scene.appState)
    });
    sceneRef.current = null;
    setEditing(true);
    try {
      setExcalidraw(await loadExcalidraw());
    } catch (error) {
      console.error("Failed to load drawing editor:", error);
      setEditing(false);
    }
  }, [editor.isEditable, node.attrs.drawing]);

  const closeEditor = useCallback(async () => {
    if (excalidraw && sceneRef.current) {
      const { elements, appState, files } = sceneRef.current;
      // saved scene keeps a white canvas background; the inline preview is
      // exported transparent so it blends with the note background
      const exportState = exportAppState(appState as never);
      try {
        const json = excalidraw.serializeAsJSON(
          elements as never,
          exportState as never,
          files as never,
          "local"
        );
        const svg = await excalidraw.exportToSvg({
          elements: elements as never,
          appState: editingAppState(appState as never),
          files: files as never,
          exportPadding: 10
        });
        const drawingBase64 = jsonToBase64(json);
        if (drawingBase64.length > MAX_DRAWING_SCENE_BYTES) {
          console.warn(
            `Drawing scene is very large (${drawingBase64.length} bytes base64); saving anyway.`
          );
        }
        updateAttributes({
          drawing: drawingBase64,
          preview: fitPreview(svgToBase64(svg.outerHTML))
        });
      } catch (error) {
        console.error("Failed to save drawing:", error);
      }
    }
    setEditing(false);
  }, [excalidraw, updateAttributes]);

  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeEditor();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editing, closeEditor]);

  // a freshly inserted empty drawing opens the editor immediately
  useEffect(() => {
    if (editor.isEditable && !node.attrs.drawing && consumeAutoOpenRequest()) {
      openEditor();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const Excalidraw = excalidraw?.Excalidraw;

  return (
    <>
      <Box
        data-drawing-block
        onClick={openEditor}
        title={
          editor.isEditable
            ? previewSvg
              ? strings.clickToEditDrawing()
              : strings.clickToStartDrawing()
            : undefined
        }
        sx={{
          position: "relative",
          border: selected
            ? "2px solid var(--accent)"
            : "2px solid transparent",
          borderRadius: "default",
          overflow: "hidden",
          cursor: editor.isEditable ? "pointer" : "default",
          // same background as the text area in the editor
          bg: "var(--background)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: previewSvg ? undefined : 56,
          p: previewSvg ? 0 : 2,
          "&:hover [data-drawing-hover-badge]": {
            opacity: 1
          }
        }}
      >
        {previewSvg ? (
          <>
            {isDark && (
              <style>{`
                /* counteract the wrapper's invert filter on embedded images so
                   they keep their original colors */
                [data-drawing-block] .drawing-preview-svg image {
                  filter: invert(1) hue-rotate(180deg);
                }
              `}</style>
            )}
            <Box
              className="drawing-preview-svg"
              aria-label={strings.drawing()}
              sx={{
                maxWidth: "100%",
                // ink-on-transparent preview: darken in dark mode (hue-rotate
                // keeps stroke colors); <image> children cancel it out via CSS above
                filter: isDark ? "invert(1) hue-rotate(180deg)" : undefined,
                "& svg": { maxWidth: "100%", height: "auto", display: "block" }
              }}
              dangerouslySetInnerHTML={{ __html: previewSvg }}
            />
          </>
        ) : (
          <Box sx={{ color: "var(--text-secondary)", fontSize: 1 }}>
            {strings.clickToStartDrawing()}
          </Box>
        )}
        {editor.isEditable && previewSvg && (
          <Box
            data-drawing-hover-badge
            sx={{
              position: "absolute",
              top: 1,
              left: 1,
              bg: "var(--background-secondary)",
              color: "var(--text)",
              borderRadius: "default",
              px: 1.5,
              py: 0.5,
              fontSize: 0,
              opacity: 0,
              transition: "opacity 0.15s ease",
              pointerEvents: "none"
            }}
          >
            {strings.clickToEditDrawing()}
          </Box>
        )}
      </Box>

      {editing &&
        createPortal(
          <Box
            className="drawing-editor-overlay"
            sx={{
              position: "fixed",
              inset: 0,
              zIndex: 1000,
              bg: "var(--background)",
              display: "flex",
              flexDirection: "column"
            }}
          >
            {/* map Excalidraw's theme variables onto Notesnook's semantic
                tokens so islands/accents follow the app theme (incl. custom
                themes); dark/light itself comes from the theme prop */}
            <style>{`
              .drawing-editor-overlay .excalidraw {
                --island-bg-color: var(--background-secondary);
                --default-bg-color: var(--background);
                --color-primary: var(--accent);
                --color-primary-darker: var(--accent);
                --color-primary-darkest: var(--accent);
                --color-primary-hover: var(--accent);
                --color-primary-light: var(--background-secondary);
                --color-primary-light-darker: var(--background-secondary);
                /* match Notesnook's theme tokens: radii + menu shadow */
                --border-radius-lg: 7px;
                --border-radius-md: 5px;
                --shadow-island: ${
                  isDark
                    ? "0px 0px 10px 0px #00000078"
                    : "0px 0px 10px 0px #00000022"
                };
              }
              /* on narrow screens the Excalidraw UI gets cramped: hide the
                 zoom/help cluster (pinch zoom still works) to free space */
              @media (max-width: 640px) {
                .drawing-editor-overlay .excalidraw .layer-ui__wrapper__top-right {
                  display: none;
                }
              }
              /* hide Excalidraw branding in the footer */
              .drawing-editor-overlay .excalidraw .footer-center {
                display: none;
              }
              .drawing-editor-overlay {
                animation: drawing-overlay-fade-in 0.15s ease;
              }
              @keyframes drawing-overlay-fade-in {
                from { opacity: 0; }
                to { opacity: 1; }
              }
            `}</style>
            <Flex
              sx={{
                height: isMobile ? 36 : 44,
                flexShrink: 0,
                alignItems: "center",
                px: 2,
                gap: 2,
                borderBottom: "1px solid var(--border)"
              }}
            >
              <Box sx={{ fontWeight: "bold" }}>{strings.drawing()}</Box>
              {tooLarge && (
                <Box
                  sx={{
                    color: "var(--accent-error, #e5484d)",
                    fontSize: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap"
                  }}
                >
                  {strings.drawingTooLarge()}
                </Box>
              )}
              <Box sx={{ flex: 1 }} />
              <Box
                as="button"
                onClick={closeEditor}
                sx={{
                  bg: "var(--accent)",
                  color: "var(--text-on-accent, #fff)",
                  border: "none",
                  borderRadius: "default",
                  px: 3,
                  py: 1,
                  cursor: "pointer"
                }}
              >
                {strings.done()}
              </Box>
            </Flex>
            <Box
              sx={{
                flex: 1,
                minHeight: 0,
                "& .excalidraw, & .excalidraw-container": {
                  height: "100%"
                }
              }}
            >
              {Excalidraw ? (
                <Excalidraw
                  initialData={initialData as never}
                  onChange={(elements, appState, files) => {
                    sceneRef.current = { elements, appState, files };
                    // live size warning, throttled to ~2x per second
                    const now = Date.now();
                    if (now - lastSizeCheck.current > 500) {
                      lastSizeCheck.current = now;
                      setTooLarge(
                        estimateSceneSize(elements, appState, files) >
                          MAX_DRAWING_SCENE_BYTES
                      );
                    }
                  }}
                  theme={isDark ? "dark" : "light"}
                  // zen only when the text editor is already in focus/zen mode
                  zenModeEnabled={zenMode}
                  UIOptions={{
                    canvasActions: {
                      // file open/save makes no sense for an embedded block;
                      // re-enable here if ever needed
                      loadScene: false,
                      saveToActiveFile: false,
                      changeViewBackgroundColor: true
                    }
                  }}
                />
              ) : (
                <Box
                  sx={{
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "var(--text-secondary)"
                  }}
                >
                  {strings.pleaseWait()}...
                </Box>
              )}
            </Box>
          </Box>,
          document.body
        )}
    </>
  );
}
