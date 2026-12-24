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
  Editor,
  getFontById,
  getTableOfContents,
  TiptapOptions,
  toBlobURL,
  usePermissionHandler
} from "@notesnook/editor";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import AlertCircleOutlineIcon from "mdi-react/AlertCircleOutlineIcon";
import EyeIcon from "mdi-react/EyeIcon";
import EyeOffIcon from "mdi-react/EyeOffIcon";
import FingerprintIcon from "mdi-react/FingerprintIcon";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { useEditorController } from "../hooks/useEditorController";
import { useSafeAreaStore } from "../hooks/useSafeArea";
import { useSettingsStore } from "../hooks/useSettings";
import { TabItem, useTabContext, useTabStore } from "../hooks/useTabStore";
import { postAsyncWithTimeout, Settings } from "../utils";
import { EditorEvents } from "../utils/editor-events";
import { pendingSaveRequests } from "../utils/pending-saves";
import Header from "./header";
import StatusBar from "./statusbar";
import Tags from "./tags";
import TiptapEditorWrapper from "./tiptap";
import Title from "./title";

globalThis.toBlobURL = toBlobURL as typeof globalThis.toBlobURL;

let didCallOnLoad = false;

const Tiptap = ({
  settings,
  getContentDiv
}: {
  settings: Settings;
  getContentDiv: () => HTMLElement;
}) => {
  const contentPlaceholderRef = useRef<HTMLDivElement>(null);
  const { colors } = useThemeColors();
  const tab = useTabContext();
  const isFocused = useTabStore((state) => state.currentTab === tab?.id);
  const [tick, setTick] = useState(0);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const noteStateUpdateTimer = useRef<NodeJS.Timeout>();
  const tabRef = useRef<TabItem>(tab);
  const biometryAvailable = useTabStore((state) => state.biometryAvailable);
  const biometryEnrolled = useTabStore((state) => state.biometryEnrolled);
  const editorRoot = useRef<HTMLDivElement>(null);
  const isFocusedRef = useRef<boolean>(false);
  const [undo, setUndo] = useState(false);
  const [redo, setRedo] = useState(false);
  const valueRef = useRef({
    undo,
    redo
  });
  const insets = useSafeAreaStore((state) => state.insets);
  tabRef.current = tab;
  valueRef.current = {
    undo,
    redo
  };
  useEffect(() => {
    setPasswordError(null);
    setShowPassword(false);
  }, [tab.session?.noteId]);

  logger("info", tabRef.current.id, "rendering");

  const restoreNoteSelection = useCallback(
    (scrollTop?: number, selection?: { to: number; from: number }) => {
      if (!tabRef.current.session?.noteId) return;
      const sel = selection || tabRef.current.session?.selection;
      if (sel && sel.to && sel.from) {
        const size = editors[tabRef.current.id]?.state.doc.content.size || 0;
        if (sel.to > 0 && sel.to <= size && sel.from > 0 && sel.from <= size) {
          editors[tabRef.current.id]?.chain().setTextSelection({
            to: sel.to,
            from: sel.from
          });
        }
      }
      containerRef.current?.scrollTo({
        left: 0,
        top: scrollTop || tabRef.current.session?.scrollTop || 0,
        behavior: "auto"
      });
    },
    []
  );

  usePermissionHandler({
    claims: {
      callout: !!settings.features?.callout?.isAllowed,
      outlineList: !!settings.features?.outlineList?.isAllowed,
      taskList: !!settings.features?.taskList?.isAllowed,
      importCsvToTable: !!settings.features?.importCsvToTable?.isAllowed,
      exportTableAsCsv: !!settings.features?.exportTableAsCsv?.isAllowed,
      insertAttachment: settings.loggedIn
    },
    onPermissionDenied: (claim) => {
      post(
        EditorEvents.pro,
        {
          feature: claim
        },
        tabRef.current.id,
        tab.session?.noteId
      );
    }
  });

  const tiptapOptions = useMemo<Partial<TiptapOptions>>(() => {
    return {
      onUpdate: ({ editor, transaction }) => {
        globalThis.editorControllers[tab.id]?.contentChange(
          editor as Editor,
          transaction.getMeta("ignoreEdit")
        );

        if (valueRef.current.undo !== editor.can().undo()) {
          setUndo(editor.can().undo());
        }
        if (valueRef.current.redo !== editor.can().redo()) {
          setRedo(editor.can().redo());
        }
      },
      openAttachmentPicker: (type) => {
        globalThis.editorControllers[tab.id]?.openFilePicker(type);
        return true;
      },
      downloadAttachment: (attachment) => {
        globalThis.editorControllers[tab.id]?.downloadAttachment(attachment);
        return true;
      },
      previewAttachment(attachment) {
        globalThis.editorControllers[tab.id]?.previewAttachment(attachment);
        return true;
      },
      getAttachmentData(attachment) {
        return globalThis.editorControllers[tab.id]?.getAttachmentData(
          attachment
        ) as Promise<string | undefined>;
      },
      getLinkData: (url: string) => {
        return postAsyncWithTimeout(EditorEvents.getLinkData, {
          url: url
        });
      },
      createInternalLink(attributes) {
        return postAsyncWithTimeout(EditorEvents.createInternalLink, {
          attributes
        });
      },
      downloadCsvTable: (csv) => {
        console.log("download csv");
        post("editor-events:download-csv", csv);
      },
      element: getContentDiv(),
      editable: !tab.session?.readonly,
      editorProps: {
        editable: () => !tabRef.current.session?.readonly,
        handlePaste: (view, event) => {
          const hasFiles = event.clipboardData?.types?.some((type) =>
            type.startsWith("Files")
          );
          if (hasFiles && event.clipboardData?.files?.length) {
            let stopped = false;
            for (let i = 0; i < event.clipboardData.files.length; i++) {
              const file = event.clipboardData.files.item(i);
              if (!file) continue;
              if (!stopped) {
                event.preventDefault();
                event.stopPropagation();
                stopped = true;
              }
              if (!file?.type.startsWith("image/")) continue;
              const reader = new FileReader();
              reader.onload = () => {
                const data = reader.result;
                if (typeof data === "string") {
                  editors[tabRef.current.id]?.commands.insertImage({
                    src: data,
                    filename: file.name,
                    mime: file.type,
                    size: file.size
                  });
                }
              };
              reader.readAsDataURL(file);
            }
            return true;
          }
        }
      },
      content: globalThis.editorControllers[tab.id]?.content?.current,
      isMobile: true,
      doubleSpacedLines: settings.doubleSpacedLines,
      openLink: (url) => {
        return globalThis.editorControllers[tab.id]?.openLink(url) || true;
      },
      copyToClipboard: (text) => {
        globalThis.editorControllers[tab.id]?.copyToClipboard(text);
      },
      onFocus: () => {
        getContentDiv().classList.remove("searching");
      },
      onSelectionUpdate: () => {
        if (tabRef.current.session?.noteId) {
          clearTimeout(noteStateUpdateTimer.current);
          noteStateUpdateTimer.current = setTimeout(() => {
            post(
              EditorEvents.saveScroll,
              {
                selection: {
                  to: editors[tabRef.current.id]?.state.selection.to,
                  from: editors[tabRef.current.id]?.state.selection.from
                }
              },
              tabRef.current.id,
              tabRef.current.session?.noteId
            );
          }, 300);
        }
      },
      onCreate() {
        setTimeout(() => {
          restoreNoteSelection();
        }, 32);
      },
      downloadOptions: {
        corsHost: settings.corsProxy
      },
      dateFormat: settings.dateFormat,
      timeFormat: settings.timeFormat as "12-hour" | "24-hour" | undefined,
      dayFormat: settings.dayFormat,
      enableInputRules: settings.markdownShortcuts
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    getContentDiv,
    tab.session?.readonly,
    settings.doubleSpacedLines,
    settings.corsProxy,
    settings.dateFormat,
    settings.timeFormat,
    settings.markdownShortcuts,
    tab.id,
    tick
  ]);

  const update = useCallback(
    (
      scrollTop?: number,
      selection?: { to: number; from: number },
      searchResultIndex?: number | string
    ) => {
      setTick((tick) => tick + 1);
      globalThis.editorControllers[tabRef.current.id]?.setTitlePlaceholder(
        strings.noteTitle()
      );
      setTimeout(() => {
        editorControllers[tabRef.current.id]?.setLoading(false);
        setTimeout(() => {
          if (searchResultIndex !== undefined) {
            globalThis.editorControllers[
              tabRef.current.id
            ]?.scrollToSearchResult(searchResultIndex);
          } else {
            restoreNoteSelection(scrollTop, selection);
          }
        }, 300);
      }, 150);
    },
    [restoreNoteSelection]
  );

  const controller = useEditorController({
    update,
    getTableOfContents: () => {
      const editor = editors[tab.id];
      return !containerRef.current || !editor
        ? []
        : getTableOfContents(editor.state.doc, containerRef.current);
    },
    scrollTop: () => containerRef.current?.scrollTop || 0,
    scrollTo: (top) => {
      containerRef.current?.scrollTo({ top, behavior: "auto" });
    },
    getContentDiv() {
      return getContentDiv();
    }
  });
  const controllerRef = useRef(controller);

  globalThis.editorControllers[tab.id] = controller;

  useLayoutEffect(() => {
    if (!getContentDiv().parentElement) {
      contentPlaceholderRef.current?.appendChild(getContentDiv());
    }
    const editorRootElement = editorRoot.current;
    editorRootElement?.classList.add("active");

    if (!didCallOnLoad) {
      didCallOnLoad = true;
      post("editor-events:load");
      pendingSaveRequests
        .getPendingContentIds()
        .then(async (result) => {
          if (result && result.length) {
            dbLogger("log", "Pending save requests found... restoring");
            await pendingSaveRequests.postPendingRequests();
          }
        })
        .catch(() => {
          logger("info", "Error restoring pending contents...");
        });
    }

    const updateFocusedTab = () => {
      if (isFocusedRef.current) return;
      isFocusedRef.current = true;
      const noteId = useTabStore
        .getState()
        .tabs.find((tab) => tab.id === useTabStore.getState().currentTab)
        ?.session?.noteId;
      post(
        EditorEvents.tabFocused,
        undefined,
        useTabStore.getState().currentTab,
        noteId
      );
      editorControllers[tabRef.current.id]?.updateTab();

      restoreNoteSelection();

      if (
        !globalThis.editorControllers[tabRef.current.id]?.content.current &&
        tabRef.current.session?.noteId
      ) {
        editorControllers[tabRef.current.id]?.setLoading(true);
      }
    };

    updateFocusedTab();

    const unsub = useTabStore.subscribe((state, prevState) => {
      if (state.currentTab !== tabRef.current.id) {
        isFocusedRef.current = false;
      }
      if (state.currentTab === prevState.currentTab && isFocusedRef.current)
        return;
      updateFocusedTab();
      logger("info", "updating scroll position");
    });
    logger("info", tabRef.current.id, "active");
    return () => {
      editorRootElement?.classList.remove("active");
      logger("info", tabRef.current.id, "inactive");
      unsub();
    };
  }, [getContentDiv, restoreNoteSelection]);

  const onClickEmptyArea: React.MouseEventHandler<HTMLDivElement> = useCallback(
    (event) => {
      const y = event.nativeEvent.pageY;
      const x = event.nativeEvent.pageX;
      const element = document.elementFromPoint(x, y);
      if (!element) return;
      if (element.id === "statusbar" || element.id === "header") {
        if (
          containerRef.current?.scrollTop &&
          containerRef.current?.scrollTop > 0
        ) {
          containerRef.current?.scrollTo({
            left: 0,
            top: 0,
            behavior: "smooth"
          });
          return;
        }

        const editor = editors[tab.id];

        const firstChildNodeType = editor?.state.doc.firstChild?.type.name;
        const isSimpleNode =
          firstChildNodeType !== "image" &&
          firstChildNodeType !== "embed" &&
          firstChildNodeType !== "attachment" &&
          firstChildNodeType !== "mathBlock" &&
          firstChildNodeType !== "horizontalRule" &&
          firstChildNodeType !== "table";
        if (isSimpleNode) {
          editor?.commands.focus("end");
          return;
        }
        editor
          ?.chain()
          .insertContentAt(0, "<p></p>", {
            updateSelection: true
          })
          .focus("end")
          .run();
      }
    },
    [tab.id]
  );

  const onClickBottomArea = useCallback(() => {
    try {
      const editor = editors[tab.id];
      const docSize = editor?.state.doc.content.size;
      if (!docSize) return;
      const lastChildNodeType = editor?.state.doc.lastChild?.type.name;
      const isSimpleNode =
        lastChildNodeType !== "image" &&
        lastChildNodeType !== "embed" &&
        lastChildNodeType !== "attachment" &&
        lastChildNodeType !== "mathBlock" &&
        lastChildNodeType !== "horizontalRule" &&
        lastChildNodeType !== "table";
      if (isSimpleNode) {
        editor?.commands.focus("end");
        return;
      }
      editor
        ?.chain()
        .insertContentAt(docSize, "<p></p>", {
          updateSelection: true
        })
        .focus("end")
        .run();
    } catch (e) {
      console.log(e);
    }
  }, [tab.id]);

  return (
    <>
      <div
        style={{
          display: isFocused ? "flex" : "none",
          flex: 1,
          flexDirection: "column",
          maxWidth: "100vw"
        }}
        spellCheck={!tab.session?.spellCheckDisabled}
        ref={editorRoot}
        onDoubleClick={onClickEmptyArea}
      >
        <Header
          hasRedo={redo}
          hasUndo={undo}
          settings={settings}
          noHeader={settings.noHeader || false}
        />

        <div
          id="editor-saving-failed-overlay"
          style={{
            display: "none",
            position: "absolute",
            zIndex: 999,
            width: "100%",
            height: "100%",
            backgroundColor: colors.primary.background,
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            rowGap: 10
          }}
        >
          <p
            style={{
              color: colors.primary.paragraph,
              fontSize: 18,
              fontWeight: "600",
              textAlign: "center",
              padding: "0px 20px",
              marginBottom: 0,
              userSelect: "none"
            }}
          >
            {strings.changesNotSaved()}
          </p>
          <p
            style={{
              color: colors.primary.paragraph,
              marginTop: 0,
              marginBottom: 0,
              userSelect: "none",
              textAlign: "center",
              maxWidth: "90%",
              fontSize: "0.9rem"
            }}
          >
            {strings.changesNotSavedDesc()}
          </p>

          <p
            style={{
              width: "90%",
              fontSize: "0.9rem",
              color: colors.primary.paragraph
            }}
          >
            <ol>
              <li>
                <p>{strings.changesNotSavedStep1()}</p>
              </li>
              <li>
                <p>{strings.changesNotSavedStep2()}</p>
              </li>
            </ol>
          </p>

          <button
            style={{
              backgroundColor: colors.primary.accent,
              borderRadius: 5,
              boxSizing: "border-box",
              border: "none",
              color: colors.static.white,
              width: 250,
              fontSize: "1em",
              height: 45,
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }}
            onMouseDown={(e) => {
              if (globalThis.keyboardShown) {
                e.preventDefault();
              }
            }}
            onClick={() => {
              const element = document.getElementById(
                "editor-saving-failed-overlay"
              );
              if (element) {
                element.style.display = "none";
              }
            }}
          >
            <p
              style={{
                userSelect: "none"
              }}
            >
              {strings.dismiss()}
            </p>
          </button>
        </div>

        <div
          onScroll={controller.scroll}
          ref={containerRef}
          id="editor-container-scroller"
          style={{
            overflowY: controller.loading ? "hidden" : "scroll",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            position: "relative",
            paddingTop: "12px"
          }}
        >
          {settings.noHeader || tab.session?.locked ? null : (
            <>
              <div
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  display: "flex",
                  alignItems: "center",
                  padding: "0px 16px",
                  paddingBottom: "3px",
                  boxSizing: "border-box",
                  minHeight: "28px"
                }}
              >
                <StatusBar
                  container={containerRef}
                  loading={controller.loading}
                />
                <Tags settings={settings} loading={controller.loading} />
              </div>

              <Title
                titlePlaceholder={controller.titlePlaceholder}
                readonly={tab.session?.readonly || settings.readonly || false}
                controller={controllerRef}
                title={controller.title}
                fontFamily={settings.fontFamily}
                dateFormat={settings.dateFormat}
                timeFormat={settings.timeFormat}
                loading={controller.loading}
              />
            </>
          )}

          {controller.loading || tab.session?.locked ? (
            <div
              style={{
                width: "100%",
                height: "100%",
                position: "absolute",
                zIndex: 999,
                backgroundColor: colors.primary.background,
                paddingRight: tab.session?.noteLocked ? 16 : 12,
                paddingLeft: tab.session?.noteLocked ? 16 : 12,
                display: "flex",
                flexDirection: "column",
                alignItems: tab.session?.noteLocked ? "center" : "flex-start",
                justifyContent: tab.session?.noteLocked
                  ? "center"
                  : "flex-start",
                boxSizing: "border-box",
                rowGap: 10
              }}
            >
              {tab.session?.noteLocked ? (
                <div
                  style={{
                    width: "100%",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    rowGap: 16
                  }}
                >
                  <div
                    style={{
                      width: "100%",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      rowGap: 8
                    }}
                  >
                    <p
                      style={{
                        color: colors.primary.heading,
                        fontSize: 18,
                        fontWeight: "600",
                        lineHeight: 1.2,
                        textAlign: "center",
                        margin: 0,
                        userSelect: "none"
                      }}
                    >
                      {controller.title}
                    </p>
                    <p
                      style={{
                        color: colors.primary.paragraph,
                        fontSize: 14,
                        textAlign: "center",
                        margin: 0,
                        userSelect: "none"
                      }}
                    >
                      {strings.thisNoteLocked()}
                    </p>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      const password = data.get("password");
                      if (!password) {
                        setPasswordError(strings.enterPassword());
                        return;
                      }

                      setPasswordError(null);
                      const biometrics = data.get("enrollBiometrics");

                      const result = await postAsyncWithTimeout(
                        EditorEvents.unlock,
                        {
                          password,
                          biometrics: biometrics === "on"
                        }
                      );

                      if (result && !result.success) {
                        setPasswordError(
                          result.error || strings.passwordIncorrect()
                        );
                      }
                      if (result?.success) setShowPassword(false);
                    }}
                    style={{
                      width: "100%",
                      display: "flex",
                      flexDirection: "column",
                      rowGap: 16,
                      alignItems: "center"
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        display: "flex",
                        flexDirection: "column",
                        rowGap: 8
                      }}
                    >
                      <div
                        style={{
                          boxSizing: "border-box",
                          width: "100%",
                          height: 40,
                          display: "flex",
                          alignItems: "center",
                          columnGap: 8,
                          paddingLeft: 12,
                          paddingRight: 12,
                          borderRadius: 8,
                          backgroundColor: colors.secondary.background,
                          border: passwordError
                            ? `1px solid ${colors.error.border}`
                            : "1px solid transparent"
                        }}
                      >
                        <input
                          placeholder={strings.enterPassword()}
                          ref={controller.passwordInputRef}
                          name="password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="off"
                          spellCheck={false}
                          onChange={() => {
                            if (passwordError) setPasswordError(null);
                          }}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            height: "100%",
                            padding: 0,
                            border: "none",
                            outline: "none",
                            fontSize: 14,
                            backgroundColor: "transparent",
                            caretColor: colors.primary.accent,
                            color: colors.primary.paragraph
                          }}
                        />
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            // keep the keyboard open and the input focused
                            e.preventDefault();
                          }}
                          onClick={() => setShowPassword((show) => !show)}
                          style={{
                            display: "flex",
                            padding: 0,
                            border: "none",
                            background: "transparent",
                            color: colors.secondary.icon
                          }}
                        >
                          {showPassword ? (
                            <EyeOffIcon size={16} />
                          ) : (
                            <EyeIcon size={16} />
                          )}
                        </button>
                      </div>
                      {passwordError ? (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            columnGap: 8,
                            color: colors.error.paragraph,
                            userSelect: "none"
                          }}
                        >
                          <AlertCircleOutlineIcon size={14} />
                          <p style={{ fontSize: 14, margin: 0 }}>
                            {passwordError}
                          </p>
                        </div>
                      ) : null}
                    </div>

                    <button
                      className="unlock-note"
                      style={{
                        backgroundColor: colors.primary.accent,
                        borderRadius: 10,
                        boxSizing: "border-box",
                        border: "none",
                        color: colors.static.white,
                        width: "100%",
                        padding: 12,
                        fontSize: 16,
                        fontWeight: "600",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center"
                      }}
                      onMouseDown={(e) => {
                        if (globalThis.keyboardShown) {
                          e.preventDefault();
                        }
                      }}
                    >
                      <span
                        style={{
                          userSelect: "none"
                        }}
                      >
                        {strings.unlockNote()}
                      </span>
                    </button>

                    {biometryAvailable && !biometryEnrolled ? (
                      <label
                        style={{
                          boxSizing: "border-box",
                          width: "100%",
                          display: "flex",
                          alignItems: "flex-start",
                          columnGap: 8,
                          padding: 12,
                          borderRadius: 10,
                          backgroundColor: colors.selected.background
                        }}
                      >
                        <input
                          type="checkbox"
                          name="enrollBiometrics"
                          style={{
                            width: 16,
                            height: 16,
                            margin: 0,
                            flexShrink: 0,
                            accentColor: colors.primary.accent
                          }}
                          onMouseDown={(e) => {
                            if (globalThis.keyboardShown) {
                              e.preventDefault();
                            }
                          }}
                        />

                        <span
                          style={{
                            color: colors.primary.paragraph,
                            fontSize: 12,
                            lineHeight: 1.2,
                            textAlign: "left",
                            userSelect: "none"
                          }}
                        >
                          {strings.vaultEnableBiometrics().trim()}
                        </span>
                      </label>
                    ) : null}
                  </form>

                  {biometryEnrolled && biometryAvailable ? (
                    <button
                      style={{
                        backgroundColor: "transparent",
                        border: "none",
                        padding: 0,
                        color: colors.primary.accent,
                        fontSize: 14,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        columnGap: 8,
                        userSelect: "none"
                      }}
                      onMouseDown={(e) => {
                        if (globalThis.keyboardShown) {
                          e.preventDefault();
                        }
                      }}
                      onClick={() => {
                        post("editor-events:unlock-biometrics");
                      }}
                    >
                      <FingerprintIcon size={16} />
                      <span>{strings.unlockWithBiometrics()}</span>
                    </button>
                  ) : null}
                </div>
              ) : (
                <>
                  <div
                    style={{
                      height: 25,
                      width: "94%",
                      backgroundColor: colors.secondary.background,
                      borderRadius: 5,
                      marginTop: 10
                    }}
                  />

                  <div
                    style={{
                      flexDirection: "row",
                      display: "flex",
                      gap: 10
                    }}
                  >
                    <div
                      style={{
                        height: 12,
                        width: 40,
                        backgroundColor: colors.secondary.background,
                        borderRadius: 5,
                        marginTop: 10
                      }}
                    />

                    <div
                      style={{
                        height: 12,
                        width: 50,
                        backgroundColor: colors.secondary.background,
                        borderRadius: 5,
                        marginTop: 10
                      }}
                    />

                    <div
                      style={{
                        height: 12,
                        width: 100,
                        backgroundColor: colors.secondary.background,
                        borderRadius: 5,
                        marginTop: 10
                      }}
                    />
                  </div>

                  <div
                    style={{
                      height: 16,
                      width: "94%",
                      backgroundColor: colors.secondary.background,
                      borderRadius: 5,
                      marginTop: 10
                    }}
                  />

                  <div
                    style={{
                      height: 16,
                      width: "94%",
                      backgroundColor: colors.secondary.background,
                      borderRadius: 5,
                      marginTop: 10
                    }}
                  />

                  <div
                    style={{
                      height: 16,
                      width: 200,
                      backgroundColor: colors.secondary.background,
                      borderRadius: 5,
                      marginTop: 10
                    }}
                  />
                </>
              )}
            </div>
          ) : null}

          <div
            style={{
              display: tab.session?.locked ? "none" : "block"
            }}
            ref={contentPlaceholderRef}
            className="theme-scope-editor"
          />

          <div
            onClick={(e) => {
              if (tab.session?.locked) return;
              onClickBottomArea();
            }}
            onMouseDown={(e) => {
              if (tab.session?.locked) return;
              if (globalThis.keyboardShown) {
                e.preventDefault();
              }
            }}
            style={{
              width: "100%",
              display: "flex",
              flex: 1,
              minHeight: 100
            }}
          />
        </div>

        <TiptapEditorWrapper
          key={[
            tick,
            tab.id,
            settings.doubleSpacedLines ? "ds" : "ss",
            settings.dateFormat,
            settings.timeFormat,
            settings.dayFormat,
            tab.session?.readonly ? "readonly" : "edit"
          ].join("-")}
          options={tiptapOptions}
          settings={settings}
          onEditorUpdate={(editor) => {
            if (!editor) {
              setUndo(false);
              setRedo(false);
            }
            if (undo !== editor.can().undo()) {
              setUndo(editor.can().undo());
            }
            if (redo !== editor.can().redo()) {
              setRedo(editor.can().redo());
            }
          }}
        />
      </div>
    </>
  );
};

const TiptapProvider = (): JSX.Element => {
  const settings = useSettingsStore((state) => state.settings);
  const { colors } = useThemeColors("editor");
  const contentRef = useRef<HTMLElement>();

  const getContentDiv = useCallback(() => {
    if (contentRef.current) {
      return contentRef.current;
    }
    const editorContainer = document.createElement("div");
    editorContainer.classList.add("selectable", "main-editor", "searching");
    editorContainer.style.flex = "1";
    editorContainer.style.cursor = "text";
    editorContainer.style.padding = "0px 16px";
    editorContainer.style.color = colors.primary.paragraph;
    editorContainer.style.fontSize = `${settings.fontSize}px`;
    editorContainer.style.lineHeight = `${settings.defaultLineHeight}`;
    editorContainer.style.fontFamily =
      getFontById(settings.fontFamily)?.font || "sans-serif";
    contentRef.current = editorContainer;

    return editorContainer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.style.color = colors.primary.paragraph;
    }
  }, [colors]);

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.style.fontSize = `${settings.fontSize}px`;
      contentRef.current.style.fontFamily =
        getFontById(settings.fontFamily)?.font || "sans-serif";
      contentRef.current.style.lineHeight = `${settings.defaultLineHeight}`;
    }
  }, [settings.fontSize, settings.fontFamily, settings.defaultLineHeight]);

  return <Tiptap settings={settings} getContentDiv={getContentDiv} />;
};

export default TiptapProvider;
