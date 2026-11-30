# The editor surface: what the shell asks of an engine

The editor shell (toolbar, tabs, title box, footer, TOC, search, attachment
progress, sync-driven content updates) is the same product on both clients.
Only the editor surface differs: Tiptap (`@notesnook/editor`) on web, the
native editor (`@notesnook/editor-native`) on desktop. This file is the audit of
what the web shell asks of that surface, and how each ask maps to the kit
contract `packages/ui/src/kit/contracts/editor.ts` (`EditorSurface`,
`EditorHandle`, `EditorSurfaceProps`, `EditorHostActions`). It was written from
web's call sites, not from desktop's implementation.

Line numbers are in `apps/universal/web/src/components/editor/` unless a path
is given.

## What the shell calls on the editor

Web's shell reaches the engine only through `IEditor` (`types.ts:43-56`), built
by `toIEditor` in `tiptap.tsx:761-806` and published to the editor manager in
`onCreate` (`tiptap.tsx:285-290`). There is no ref.

| Shell need (web call site)                                                             | Contract member today                                       | Status                                             |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------- |
| Focus, with a saved position (`index.tsx:316, 969`; `title-box.tsx:143`)               | `EditorHandle.focus(options?)`                              | covered                                            |
| Remote and other-tab content (`index.tsx:290, 300, 390`)                               | `EditorHandle.updateContent(html)`                          | covered, see 2                                     |
| Attach files, insert (`index.tsx:620, 649, 812`)                                       | `EditorHandle.attachFiles(...files)`                        | covered                                            |
| Attachment progress (`index.tsx:517`)                                                  | `EditorHandle.sendAttachmentProgress(hash, progress)`       | covered                                            |
| Search (`action-bar.tsx:164`)                                                          | `EditorHandle.startSearch()`                                | covered                                            |
| Read the HTML (`action-bar.tsx:484`, `footer.tsx:303`)                                 | `EditorHandle.getContent()`                                 | covered                                            |
| Read the selection (`index.tsx:541`)                                                   | `EditorHandle.getSelection()`                               | covered                                            |
| Scroll to a heading or block by id (`index.tsx:900, 942`; `table-of-contents.tsx:161`) | `EditorHandle.scrollToHeading(id)`                          | covered (the id is an element id on web; see 3)    |
| Undo and redo state for the toolbar (`tiptap.tsx:291-292, 349-350`)                    | `onUndoRedoChange({canUndo, canRedo})`; `undo()`/`redo()`   | covered; the shell never calls undo or redo itself |
| Word, character and paragraph counts (`tiptap.tsx:138-163, 293-425`)                   | `onStatisticsChange(stats)`                                 | covered                                            |
| TOC and headings (`tiptap.tsx:311, 320-325, 351-353`)                                  | `onHeadingsChange(headings)`                                | covered                                            |
| Selection for the toolbar and status (`tiptap.tsx:361`, debounced 500 ms)              | `onSelectionChange(selection)`                              | covered                                            |
| Editor ready, with the handle (`tiptap.tsx:286`; `index.tsx:558`)                      | `onReady(handle)`                                           | covered                                            |
| Auto-save turned off for a large note (`tiptap.tsx:525-528`; `index.tsx:657`)          | `onAutoSaveDisabled()`                                      | covered                                            |
| Paste or drop of files (`tiptap.tsx:260-263`)                                          | `onAttachFiles(files)`                                      | covered                                            |
| Download and preview an attachment (`tiptap.tsx:428-429`)                              | `host.downloadAttachment`, `host.previewAttachment`         | covered                                            |
| Insert an internal (note) link (`tiptap.tsx:430`)                                      | `host.createInternalLink`                                   | covered                                            |
| Open a link, link metadata, clipboard (`tiptap.tsx:357, 436-437`)                      | `host.openLink`, `host.getLinkData`, `host.copyToClipboard` | covered                                            |
| Insert an attachment from the picker (`tiptap.tsx:427`)                                | `host.openAttachmentPicker`                                 | covered                                            |
| Plan-denied commands (desktop only today)                                              | `deniedPermissions`                                         | covered                                            |
| Placeholder, read-only, session and nonce                                              | `placeholder`, `readonly`, `sessionId`, `nonce`             | covered                                            |

Everything in the left column is covered by a contract member, so the contract
already holds the shell's commands and events. What the contract does not yet
hold is below.

## Gaps the contract had, and how step 2 closed them

Checking the call sites while building web's surface corrected two of the
gaps the first audit listed, and settled the rest:

1. **Save versus programmatic change.** Web's `onChange(content, ignoreEdit)`
   (`tiptap.tsx:75-78`) looked like it needed a flag in the contract. It does
   not: `onUpdate` returns before calling it when `ignoreEdit` or `preventSave`
   is set (`tiptap.tsx:332-335`), and the Ctrl+S path passes `false`, so the
   shell always saw `false`. The contract's `onSave(html)` is called for user
   edits and explicit saves only; `updateContent` never calls it.
2. **Eager versus lazy content.** The shell's save handler called the content
   getter at once, so passing the HTML string costs the same. `onSave` keeps
   `(html: string)`. `onContentChange` is only a "something changed" signal on
   both shells (they stamp the time), so it is now `() => void` and the
   desktop surface no longer passes the HTML it had no reader for.
3. **Scroll target.** `scrollIntoViewById` takes an element id; the contract's
   `scrollToHeading(id)` takes the TOC id, which is that element id. Web's
   handle calls `scrollIntoViewById` with the TOC's margin.
4. **Attachment data.** Tiptap takes attachment bytes through JS (base64, or
   the HTML text of a web clip); the native editor takes a temporary file path.
   Both are host actions: `host.getAttachmentData` (web) and
   `host.resolveAttachmentPath` (desktop). An engine uses the one it needs.
5. **Engine settings.** Font, spacing, date and time formats, markdown
   shortcuts and ligatures were already read from the settings and editor
   stores inside `TiptapWrapper` (`tiptap.tsx:603-615`), not passed in by the
   shell. Nothing to add to the contract.

Web's surface is `web/src/components/editor/surface.tsx`. It wraps
`TiptapWrapper` (unchanged), forwards a handle that delegates to the editor
Tiptap publishes in the editor manager, maps `host` to Tiptap's callbacks, and
publishes statistics, headings and undo/redo state through the contract's
callbacks by subscribing to the manager entries Tiptap already writes. The
shell (`index.tsx`) mounts it with contract props. Differences from before,
none of which changes saving or the editor's behaviour:

- `onReady(handle)` is called where `onLoad(editor?)` was, with a handle that
  does nothing until the editor exists. The shell used to skip restoring the
  selection when neither the callback nor the manager had an editor; it now
  asks for the focus on the next tick, and the handle ignores it if there is
  still no editor.
- Pasted files reach the shell as `PickedFile`s (`toPickedFile`) and the shell
  converts them back with `pickedFileToFile`, which returns the original
  `File`.

## Web-only inputs (stay per target)

- `isMobile`, `isTablet`, `downloadOptions` (`tiptap.tsx:79-117`): web's layout
  and download UI. Not part of the contract.
- `editorContainer` factory, the Ctrl+wheel zoom listener, the `toolbarScroll`
  lookup, the loading class toggles and the paragraph-append click on
  `view.dom` (`tiptap.tsx:515, 558, 642-673, 721-737`): DOM only, inside the
  Tiptap surface.
- `onInsertAttachment`: the contract's `host.openAttachmentPicker`.
- `onAttachFile` (`tiptap.tsx:98`): declared, never destructured or used.
  Drop it.
- `onFocus` (`tiptap.tsx:279`): passed through, no shell call site found. Drop
  it unless a call site turns up in step 2.

## What the shell keeps in shared code

The shell's state is already in shared stores: `useEditorManager`
(`editors`, `activeEditorId`, `editorConfig`, `toolbarConfig`,
`tableOfContents`), `useEditorStore` (`activeBlockId`,
`activeSearchResultId`, `editorMargins`, `saveState`, `setTitle`),
`useSearchStore.isSearching` and `useAppStore.isFocusMode`. Desktop's shell
reads the same stores. So what is per target in the shell is the DOM and
layout code (listed in `SHARING.md`), not the logic that drives the editor.

## Native engine

Desktop's surface implements every `EditorHandle` member through the native
editor's `run` names (`apps/universal/desktop/src/targets/desktop/ui/editor.tsx:181-212`).
This audit did not read `native-editor`'s command list, so whether each
`run` name exists there is unchecked. Gaps found there go to native-editor as
their own task, not here.

## Import map (for the moves in step 3)

Importers of the web editor modules, by module, were listed with
`rg -n` across `web/src`, `desktop/src` and `app/src`. Paths such as
`components/editor/manager` or `dialogs/settings/editor-fonts` do not exist
under `app/src`: the overlay resolves them to the target's own file, as
`SHARING.md` describes. Those are not dangling imports.
