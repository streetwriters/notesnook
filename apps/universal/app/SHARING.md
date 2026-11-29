# What is shared and what stays per target

Code both clients run lives once, in `app/src`. Each client's app folder
(`web/src`, `desktop/src/app`) holds only what has to differ, and every such
file is listed below with the reason. A file that is not listed here and
exists in a client's app folder needs an entry (or a move to `app/src`).
`node apps/universal/app/tools/check-sharing.mjs` (from the repo root) fails when
a file is identical in both client folders or is missing from this list.

## How much is shared

Before sharing began (commit 3ec31cd77), 284 file paths existed in both
clients' app folders. 214 of them (75.4%) now live once in `app/src`. The 70
that stay per target are listed below, in four groups: 8 are the shell and
entry points, 10 the editor (Tiptap against the native editor), 23 the
platform and service wiring, and 29 that need the DOM, CSS or a web-only
library (web's virtualized lists, react-modal, DOM split panes, CSS grids,
hover selectors, theme-ui styling, the themes server's client). The 85%
target would need 28 more shared files, which are exactly that group. They
stay per target: sharing them would change how web renders, and no shared
layout contract exists for them yet. The share is reported, not enforced.

## How a shared file finds per-target code

`app/src` is laid over each client's app folder as one tree:

- A relative import (`../assets`, `./sortable-navigation-item`) resolves in
  the importing file's own folder first, then at the same path in the other
  root. So a shared file can import a per-target module by its path, and a
  client file can import a shared one as if it sat next to it.
- A package import from a shared file (`@notesnook/core`, `zustand`)
  resolves as if the client had made it, from the client's `node_modules`.
- TypeScript does the same through `rootDirs` plus exact `paths` entries in
  each client's `tsconfig.json`. `node app/tools/sync-tsconfig-paths.mjs`
  (run in `apps/universal`) adds the entries a newly shared file needs;
  `--check` fails when one is missing.
- Vite (web) and Metro (desktop) get it from `app/tools/overlay.cjs`
  (`createOverlay(<client app folder>)`), wired into `web/vite.config.ts`,
  `web/vitest.config.ts`, `desktop/metro.config.js` and
  `desktop/vitest.unit.config.ts`.

Shared code type-checks twice: against the web kit and web platform in
`web`'s `tsc`, and against the kit and platform contracts in `desktop`'s.
Small behaviour differences sit behind `environment.platform` in the shared
file; a difference in what a module imports goes into a small per-target
module both targets give at the same path.

## Per-target modules shared code imports

Both targets have these at the same path, so shared code can import them.
Each is a few lines.

| Path                                                         | Web                                                                                                                 | Desktop                                                                            |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `assets/index.ts`                                            | Vite asset URLs (`*.svg?url`)                                                                                       | the tables `tools/gen-assets.mjs` generates                                        |
| `components/icon-factory.ts`                                 | web's mdi-path icon in a theme-ui Flex                                                                              | the kit's icon factory                                                             |
| `components/navigation-menu/sortable-navigation-item.tsx`    | @dnd-kit's `useSortable` (DOM listeners, CSS transforms)                                                            | the plain item; the kit's SortableList moves rows                                  |
| `hooks/use-resolved-item.ts`                                 | `@notesnook/common`'s hook (deferred values, transitions)                                                           | resolves rows without per-row transitions, which cut the native renderer's commits |
| `common/toolbar-definitions.ts`, `common/toolbar-types.ts`   | re-exported from `@notesnook/editor`                                                                                | from `@notesnook/editor-ui`, which web does not depend on                          |
| `dialogs/settings/editor-fonts.ts`                           | from `@notesnook/editor` (Tiptap)                                                                                   | the same list, since desktop ships no Tiptap                                       |
| `dialogs/theme-metadata.ts`                                  | from `@notesnook/themes-server`                                                                                     | the fields it reads; desktop does not depend on the server package                 |
| `dialogs/buy-dialog/paddle-types.ts`                         | from `@paddle/paddle-js`                                                                                            | the shapes `types.ts` needs; desktop has no Paddle.js                              |
| `components/editor/types.ts`, `components/editor/manager.ts` | Tiptap's `Attachment` and `TOCItem`                                                                                 | the kit's editor contracts (`EditorAttachment`, `EditorHeading`)                   |
| `utils/config.ts`                                            | the config service alone (`../platform/config`), since workers import it and must not load the window-only services | `@platform`'s config                                                               |

## Files both targets have, kept apart

| Path                                                                                                                       | Why                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app.tsx`                                                                                                                  | Web's shell is a DOM page (ScopedThemeProvider, react-hot-toast, CSS font sizes); desktop's takes the title-bar inset, the kit's TitleBar and PopoverHost, and waits for the database host. |
| `bootstrap.tsx`                                                                                                            | Web's routes are lazy `import()`s and read the browser history; Hermes can't lazy-load, so desktop's routes hold their components.                                                          |
| `root.tsx`                                                                                                                 | Web mounts with react-dom's `createRoot`; desktop runs `boot()` on the GPUI root view (with its demo and platform smoke screens).                                                           |
| `common/dialog-manager.tsx`                                                                                                | Web renders each dialog in its own DOM root; desktop has no document and renders dialogs in a store-driven host.                                                                            |
| `common/themes-router.ts`                                                                                                  | Web lists themes through the themes server's tRPC client and React Query; desktop uses a small fetch client.                                                                                |
| `components/attachment/index.tsx`                                                                                          | Web's rows are table rows in a TableVirtuoso; desktop's are flex rows with fixed column widths.                                                                                             |
| `components/day-picker/index.tsx`                                                                                          | Web uses @rehookify/datepicker on a CSS grid; desktop builds the calendar from dayjs in flex rows.                                                                                          |
| `components/dialog/index.tsx`                                                                                              | Web's dialog is react-modal (reads its DOM for sizing); desktop's is the kit's Modal with its own backdrop.                                                                                 |
| `components/diff-viewer/index.tsx`                                                                                         | Web scrolls both versions together with react-scroll-sync over DOM scroll containers and renders HTML; desktop has neither.                                                                 |
| `components/editor/action-bar.tsx`                                                                                         | Web reorders tabs with @dnd-kit; desktop with the kit's SortableList.                                                                                                                       |
| `components/editor/footer.tsx`                                                                                             | Web toggles fullscreen through the DOM; desktop through windowControls and reads the native editor's word count.                                                                            |
| `components/editor/index.tsx`                                                                                              | Web mounts Tiptap; desktop hosts the native editor with its toolbar and host actions.                                                                                                       |
| `components/editor/picker.ts`                                                                                              | Web hashes a DOM File with p-queue workers; desktop hashes PickedFile bytes with the platform's xxh64.                                                                                      |
| `components/editor/table-of-contents.tsx`                                                                                  | Web scrolls the heading's DOM node into view; desktop asks the native editor to scroll.                                                                                                     |
| `components/editor/title-box.tsx`                                                                                          | Web sizes a DOM textarea itself; the kit's native text field has no style height or field sizing.                                                                                           |
| `components/error-boundary/index.tsx`                                                                                      | Web listens for window errors, removes the splash element and reloads the page; desktop has none of these.                                                                                  |
| `components/hash-router/index.tsx`                                                                                         | Web renders the editor tabs from the hash router; desktop mounts them in its layout and resolves hash routes once the database host is ready.                                               |
| `components/importer/components/file-provider-handler.tsx`                                                                 | Web takes files from react-dropzone and hashes them with hash-wasm; desktop picks files through @platform.                                                                                  |
| `components/lightbox/index.tsx`                                                                                            | Web's viewer is DOM (document listeners, body classes, touch and page coordinates); desktop uses the kit's pointer events.                                                                  |
| `components/loaders/list-loader.tsx`                                                                                       | Web draws the skeleton with react-loading-skeleton (DOM and CSS); desktop with kit boxes.                                                                                                   |
| `components/monthly-activity-heatmap/index.tsx`                                                                            | Web shows tooltips with `:hover` descendant selectors, which desktop's sx doesn't match.                                                                                                    |
| `components/navigation-menu/index.tsx`                                                                                     | Web reorders the sidebar with @dnd-kit (DndContext, sensors, DragOverlay); desktop's ReorderableList uses the kit's SortableList.                                                           |
| `components/note/index.tsx`                                                                                                | Web styles with theme-ui's `useThemeUI` and `alpha`; desktop uses the kit's data colours and opens and prints through @platform.                                                            |
| `components/notebook-picker.tsx`                                                                                           | Web reveals the add buttons with `:hover`/`:focus-within` selectors on a VirtualizedTree; desktop draws flat rows in a ScrollContainer.                                                     |
| `components/otp-input/index.tsx`                                                                                           | Web reads a pasted code from the input's paste event; the desktop text field raises none.                                                                                                   |
| `components/pdf-preview/index.tsx`                                                                                         | Web uses @react-pdf-viewer (DOM, canvas, its stylesheet); desktop uses the kit's PDF viewer.                                                                                                |
| `components/placeholders/index.tsx`                                                                                        | Web imports the empty-list illustrations as SVG files; desktop draws the generated ones.                                                                                                    |
| `components/publish-view/index.tsx`                                                                                        | Web binds the form with react-hook-form; desktop keeps it in local state.                                                                                                                   |
| `components/split-pane/index.tsx`                                                                                          | Web's split pane is DOM (window mouse listeners, ResizeObserver, a stylesheet); desktop re-exports the kit's SplitPane.                                                                     |
| `components/theme-provider/index.tsx`                                                                                      | Web writes the theme into a style element, a theme-color meta and the html element; desktop has no document.                                                                                |
| `components/title-bar/index.tsx`                                                                                           | Web draws DOM window buttons; desktop uses the kit's TitleBar.                                                                                                                              |
| `components/virtualized-grid/index.tsx`, `components/virtualized-list/index.tsx`, `components/virtualized-table/index.tsx` | Web virtualizes with @tanstack/react-virtual over the DOM scroll element; desktop uses the kit's lists.                                                                                     |
| `dialogs/add-reminder-dialog.tsx`                                                                                          | Web lays the pickers out with CSS grid and theme-ui menus; desktop uses the kit's Select in flex rows.                                                                                      |
| `dialogs/attach-files-dialog.tsx`                                                                                          | Web compresses DOM Files with p-queue; desktop handles PickedFiles with the platform's image compressor.                                                                                    |
| `dialogs/attachments-dialog.tsx`                                                                                           | Web uses TableVirtuoso's table props and a donut chart; desktop's TableVirtuoso has no table props.                                                                                         |
| `dialogs/buy-dialog/features.tsx`, `dialogs/buy-dialog/plan-list.tsx`                                                      | Web lays the plans and features out with CSS grid, which desktop's layout lacks.                                                                                                            |
| `dialogs/buy-dialog/paddle.tsx`                                                                                            | Web embeds Paddle.js checkout (iframe, window messages); desktop shows checkout in the kit's WebView.                                                                                       |
| `dialogs/command-palette/command-palette-dialog.tsx`                                                                       | Web uses react-virtuoso's GroupedVirtuoso and `<b>` highlights; desktop the kit's Virtuoso.                                                                                                 |
| `dialogs/edit-profile-picture-dialog.tsx`                                                                                  | Web crops with react-avatar-editor on a canvas; desktop with the kit's AvatarEditor.                                                                                                        |
| `dialogs/feature-dialog.tsx`                                                                                               | Web reads `Config.has`, which desktop's config service (MMKV, no key listing) doesn't have.                                                                                                 |
| `dialogs/mfa/multi-factor-dialog.tsx`, `dialogs/mfa/steps.tsx`                                                             | Web submits the steps as a DOM form and uses phone, file-saver and react-qrcode-logo; desktop submits through `mfa/submit.ts` and saves through @platform.                                  |
| `dialogs/note-linking-dialog.tsx`                                                                                          | Web takes LinkAttributes from Tiptap; desktop declares the native editor's.                                                                                                                 |
| `dialogs/recovery-key-dialog.tsx`                                                                                          | Web renders the key with react-qrcode-logo to a canvas and saves with file-saver; desktop uses the kit's QRCode and @platform files.                                                        |
| `dialogs/settings/components/customize-toolbar.tsx`                                                                        | Web edits Tiptap's toolbar with @dnd-kit and DOM lookups; desktop the native editor's with the kit's SortableList.                                                                          |
| `dialogs/settings/components/subscription-status.tsx`                                                                      | Web lays the usage table out with CSS grid; desktop with flex rows.                                                                                                                         |
| `dialogs/settings/components/themes-selector.tsx`                                                                          | Web lists themes with the tRPC client and React Query; desktop with the fetch client.                                                                                                       |
| `hooks/use-drag-handler.ts`                                                                                                | Web checks drag bounds on DOM elements; desktop's host reports enter and leave itself.                                                                                                      |
| `hooks/use-slider.ts`                                                                                                      | Web slides by scroll position of DOM nodes; desktop by an index.                                                                                                                            |
| `interfaces/key-store.ts`, `interfaces/key-value.ts`                                                                       | Each keeps the key storage it has always written: web IndexedDB with CryptoKey objects, desktop the platform's kvStore and safeStorage. Data written before the move must open unchanged.   |
| `utils/feature-check.ts`                                                                                                   | Web probes browser APIs (OPFS, Cache, transferable streams); desktop reads fixed answers from environment.                                                                                  |
| `utils/network-check.ts`                                                                                                   | Web polls in a worker; desktop asks `lifecycle.waitForInternet`.                                                                                                                            |
| `utils/streams/unzip-stream.ts`                                                                                            | Web streams the picked File (a ZipEntry is a Blob); desktop reads PickedFile bytes.                                                                                                         |
| `utils/task-scheduler.ts`                                                                                                  | Web runs cron in a worker; desktop in-process.                                                                                                                                              |
| `utils/version.ts`                                                                                                         | Web's version comes from build constants and the service worker, and web's environment is derived from it; desktop reads environment.                                                       |
| `utils/webauthn.ts`                                                                                                        | Web lets the browser ask for the security key's PIN; desktop passes the PIN it asked for.                                                                                                   |
| `views/app-lock.tsx`                                                                                                       | Web detects idle time from DOM activity events; desktop has none and reveals its window.                                                                                                    |
| `views/auth.tsx`, `views/recovery.tsx`, `views/email-confirmed.tsx`                                                        | Web reads and replaces the browser location and saves with file-saver; desktop uses its history and @platform.                                                                              |
| `views/checkout.tsx`, `views/payments.tsx`                                                                                 | Web runs Paddle's checkout (and posts to the mobile webview bridge); desktop can't run Paddle.js.                                                                                           |

## Web-only files (`web/src`)

| Path                                                                                             | Why                                                                                           |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `index.ts`, `index.html`, `polyfills.ts`, `global.d.ts`, `app.css`                               | The page, its entry and its globals.                                                          |
| `service-worker*.ts`                                                                             | The service worker and its registration.                                                      |
| `platform/**`                                                                                    | Web's implementation of the `@platform` services.                                             |
| `common/sqlite/**`, `interfaces/{file-store,fs,storage,nncrypto,nncrypto.worker,opfs.worker}.ts` | wa-sqlite on OPFS/IndexedDB, the OPFS file store and the crypto worker behind web's platform. |
| `utils/*.worker.ts`, `utils/web-extension-*.ts`                                                  | Workers and the web clipper bridge.                                                           |
| `utils/data-transfer.ts`, `utils/toast.tsx`, `utils/html.ts`                                     | DOM drag images, react-hot-toast, and HTML helpers only web's per-target code uses.           |
| `utils/pick-files.ts`                                                                            | Turns the picked files into the browser's own `File` objects for code that streams them. The shared picker is `app/src/utils/file-picker.ts`. |
| `components/icons/index.tsx`                                                                     | Icons from @mdi/react and SVG components.                                                     |
| `components/editor/tiptap.tsx`                                                                   | The Tiptap editor.                                                                            |
| `components/pdf-preview/links-plugin.tsx`, `components/split-pane/*`                             | Parts of web's PDF viewer and DOM split pane.                                                 |
| `components/announcements/body.jsx`, `components/auth-container/index.jsx`                       | Laid out with CSS grid and window links; desktop has its own `.tsx`.                          |
| `re-exports/react-qrcode-logo.ts`                                                                | Lazy QR code import.                                                                          |
| `assets/**`                                                                                      | The image and font files Vite bundles.                                                        |

## Desktop-only files (`desktop/src/app`)

| Path                                                                                                                                                                               | Why                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `**/*.generated.ts`                                                                                                                                                                | Icons, illustrations and images generated by `tools/gen-assets.mjs`; the GPUI host can't import asset files.                   |
| `boot.ts`, `demo.tsx`, `platform-smoke.tsx`, `utils/startup.ts`, `utils/migration-overlay.ts`                                                                                      | Native start-up (database host, key store, Electron database migration) and its status screens.                                |
| `dev/**`                                                                                                                                                                           | Developer tools for the native host.                                                                                           |
| `components/icons.ts`, `components/svg-image/index.tsx`, `components/navigation-menu/logo.tsx`                                                                                     | Draw the generated glyphs and images; web uses @mdi/react, `<img>` and an SVG sprite.                                          |
| `components/editor/{attachment-temp,host-actions,use-host-actions,use-denied-permissions}.ts`, `utils/note-statistics.ts`, `utils/replace-date-time.ts`, `common/toolbar-icons.ts` | The native editor's host bridge, counts, date/time placeholders and toolbar icons; Tiptap does these inside the editor on web. |
| `components/unlock-screen/index.tsx`, `components/window-reveal.tsx`                                                                                                               | The native lock screen (keychain) and showing the window once drawn.                                                           |
| `components/announcements/body.tsx`, `components/auth-container/index.tsx`                                                                                                         | Flex layouts of what web lays out with CSS grid.                                                                               |
| `dialogs/components/**`                                                                                                                                                            | Stand-ins for what web's per-target dialogs draw with raw HTML (date input, markdown, radio, anchored popover, field).         |
| `dialogs/desktop-bridge.ts`, `dialogs/mfa/submit.ts`                                                                                                                               | The desktop bridge web's Electron code used, and the MFA step submit desktop's steps use.                                      |
| `hooks/use-escape.ts`, `utils/{clipboard,fullscreen,is-email,page-visibility,secure-random,toast}.ts`, `utils/data-transfer.tsx`, `common/not-implemented.ts`                      | Helpers only desktop's per-target files use.                                                                                   |
| `**/*.test.ts`                                                                                                                                                                     | Desktop's unit tests of desktop code.                                                                                          |
