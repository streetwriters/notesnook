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

| Shell need (web call site)                                                 | Contract member today                                   | Status        |
| -------------------------------------------------------------------------- | ------------------------------------------------------- | ------------- |
| Focus, with a saved position (`index.tsx:316, 969`; `title-box.tsx:143`)   | `EditorHandle.focus(options?)`                          | covered       |
| Remote and other-tab content (`index.tsx:290, 300, 390`)                   | `EditorHandle.updateContent(html)`                      | covered, see 2 |
| Attach files, insert (`index.tsx:620, 649, 812`)                           | `EditorHandle.attachFiles(...files)`                    | covered       |
| Attachment progress (`index.tsx:517`)                                      | `EditorHandle.sendAttachmentProgress(hash, progress)`   | covered       |
| Search (`action-bar.tsx:164`)                                              | `EditorHandle.startSearch()`                            | covered       |
| Read the HTML (`action-bar.tsx:484`, `footer.tsx:303`)                     | `EditorHandle.getContent()`                             | covered       |
| Read the selection (`index.tsx:541`)                                       | `EditorHandle.getSelection()`                           | covered       |
| Scroll to a heading or block by id (`index.tsx:900, 942`; `table-of-contents.tsx:161`) | `EditorHandle.scrollToHeading(id)`        | covered (the id is an element id on web; see 3) |
| Undo and redo state for the toolbar (`tiptap.tsx:291-292, 349-350`)        | `onUndoRedoChange({canUndo, canRedo})`; `undo()`/`redo()` | covered; the shell never calls undo or redo itself |
| Word, character and paragraph counts (`tiptap.tsx:138-163, 293-425`)        | `onStatisticsChange(stats)`                             | covered       |
| TOC and headings (`tiptap.tsx:311, 320-325, 351-353`)                      | `onHeadingsChange(headings)`                            | covered       |
| Selection for the toolbar and status (`tiptap.tsx:361`, debounced 500 ms)  | `onSelectionChange(selection)`                          | covered       |
| Editor ready, with the handle (`tiptap.tsx:286`; `index.tsx:558`)          | `onReady(handle)`                                       | covered       |
| Auto-save turned off for a large note (`tiptap.tsx:525-528`; `index.tsx:657`) | `onAutoSaveDisabled()`                              | covered       |
| Paste or drop of files (`tiptap.tsx:260-263`)                              | `onAttachFiles(files)`                                  | covered       |
| Download and preview an attachment (`tiptap.tsx:428-429`)                  | `host.downloadAttachment`, `host.previewAttachment`     | covered       |
| Insert an internal (note) link (`tiptap.tsx:430`)                          | `host.createInternalLink`                                | covered       |
| Open a link, link metadata, clipboard (`tiptap.tsx:357, 436-437`)          | `host.openLink`, `host.getLinkData`, `host.copyToClipboard` | covered   |
| Insert an attachment from the picker (`tiptap.tsx:427`)                    | `host.openAttachmentPicker`                             | covered       |
| Plan-denied commands (desktop only today)                                  | `deniedPermissions`                                     | covered       |
| Placeholder, read-only, session and nonce                                  | `placeholder`, `readonly`, `sessionId`, `nonce`         | covered       |

Everything in the left column is covered by a contract member, so the contract
already holds the shell's commands and events. What the contract does not yet
hold is below.

## Gaps the contract has to close (step 2)

1. **Save versus programmatic change.** Web's `onChange(content, ignoreEdit)`
   (`tiptap.tsx:75-78`, fired at `:245` and `:339-342`) tells the shell whether
   a change is a user edit to save or a programmatic update to leave alone.
   `onContentChange(html)` has no such flag. Decision: the surface fires
   `onContentChange` and `onSave` only for user edits, and `updateContent`
   never fires them (web already sets `preventSave` on that path,
   `tiptap.tsx:773-788`). The contract then needs no flag.
2. **Lazy versus eager content.** Web passes the HTML as a getter, so
   serialising happens only when the shell saves. The contract's
   `onContentChange(html: string)` serialises on every change. Options:
   (a) keep the string and accept the cost on large notes, (b) pass a getter
   `() => string` as web does, (c) debounce. Recommend (b): it keeps web's save
   timing and costs the native side nothing, since it can wrap its own read.
3. **Scroll target.** `scrollIntoViewById` takes an element id on web. The
   contract calls the same action `scrollToHeading(id)`. Both sides pass the
   TOC or search id they already have, so only the name differs. Recommend
   keeping `scrollToHeading` and documenting that the id is the TOC's id.
4. **Attachment data.** Web's `onGetAttachmentData` (`tiptap.tsx:431`) returns
   the bytes the engine renders, because web has no file paths. The contract's
   `host.resolveAttachmentPath(hash)` returns a path, which web cannot supply.
   Recommend a `resolveAttachmentSource(hash)` returning a URL the engine can
   load: a blob URL on web, a file path on desktop. Both targets implement it;
   the engine treats it as an opaque URL.
5. **Engine settings.** Font, font family, double spacing, date, time and day
   formats, markdown shortcuts, ligatures and spellcheck come in as props on
   web (`tiptap.tsx:603-615`). The contract has none. Recommend the surface
   reads the editor config from the shared editor store
   (`apps/universal/app/src/stores/editor-store.ts`) in both targets, so the
   shell passes nothing and the two shells cannot drift.

## Web-only inputs (stay per target)

- `isMobile`, `isTablet`, `downloadOptions` (`tiptap.tsx:79-117`): web's layout
  and download UI. Not part of the contract.
- `editorContainer` factory, the Ctrl+wheel zoom listener, the `toolbarScroll`
  lookup, the loading class toggles and the paragraph-append click on
  `view.dom` (`tiptap.tsx:515, 558, 642-673, 721-737`): DOM only, inside the
  Tiptap surface.
- `onInsertAttachment` (`index.tsx:569-656`): web's attachment-row insert.
  Folded into `attachFiles` and `resolveAttachmentSource`; not a separate member.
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
