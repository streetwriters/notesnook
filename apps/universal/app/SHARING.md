# What is shared and what stays per target

Code both clients run lives once, in `app/src`. Each client's app folder
(`web/src`, `desktop/src/app`) holds only what has to differ, and every such
file is listed below with the reason. A file that is not listed here and
exists in a client's app folder needs an entry (or a move to `app/src`).
`node apps/universal/app/tools/check-sharing.mjs` (from the repo root) fails when
a file is identical in both client folders or is missing from this list.

## How much is shared

Before sharing began (commit 3ec31cd77), 284 file paths existed in both
clients' app folders. Two of them, `views/recovery.tsx` and
`views/email-confirmed.tsx`, are web-only (the links open in a browser, and the
desktop app has no way to reach them), so desktop's copies were deleted and
the base is 282. 266 of them (94.3%) now live once in `app/src`. The 14
that stay per target are listed below (two more now exist on one side only:
web's `components/title-bar` was deleted and `utils/html.ts` is only web's),
in four kinds: the shell and entry points, the editor (Tiptap against the
native editor), the platform and service wiring, and the files that need the DOM, CSS or a web-only
library (web's virtualized table, CSS grids,
hover selectors, theme-ui styling). The 85%
target is met. What stays is that group: sharing those files would change how web renders, and no shared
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

| Path                                                       | Web                                                                                                                 | Desktop                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `assets/index.ts`                                          | Vite asset URLs (`*.svg?url`)                                                                                       | the tables `tools/gen-assets.mjs` generates                                        |
| `hooks/use-resolved-item.ts`                               | `@notesnook/common`'s hook (deferred values, transitions)                                                           | resolves rows without per-row transitions, which cut the native renderer's commits |
| `dialogs/buy-dialog/paddle-types.ts`                       | from `@paddle/paddle-js`                                                                                            | the shapes `types.ts` needs; desktop has no Paddle.js                              |
| `components/error-boundary/frame.tsx`                      | the page the error screen sits on: its own theme provider, removes the splash                                       | a flex column with the kit's ScrollContainer                                       |
| `utils/config.ts`                                          | the config service alone (`../platform/config`), since workers import it and must not load the window-only services | `@platform`'s config                                                               |

## Files both targets have, kept apart

| Path                                                       | Why                                                                                                                                                                                                                                   |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app.tsx`                                                  | Web's shell is a DOM page (ScopedThemeProvider, CSS font sizes); desktop's takes the title-bar inset, the kit's TitleBar and PopoverHost, and waits for the database host.                                                            |
| `bootstrap.tsx`                                            | Web's routes are lazy `import()`s and read the browser history; Hermes can't lazy-load, so desktop's routes hold their components.                                                                                                    |
| `root.tsx`                                                 | Web mounts with react-dom's `createRoot`; desktop runs `boot()` on the GPUI root view (with its demo and platform smoke screens).                                                                                                     |
| `components/attachment/index.tsx`                          | Web's rows are table rows in a TableVirtuoso; desktop's are flex rows with fixed column widths.                                                                                                                                       |
| `components/diff-viewer/index.tsx`                         | Web scrolls both versions together with react-scroll-sync over DOM scroll containers and renders HTML; desktop has neither.                                                                                                           |
| `components/editor/surface.tsx`                            | The editor engine behind the shell's props: web mounts Tiptap and builds its host actions; desktop wraps the native editor and adds its toolbar spacer, host actions, denied permissions and state publishing to the editor manager. |
| `components/editor/preview-document.ts`                    | How a PDF reaches the side panel: web gives the viewer a blob URL; the native viewer takes a `data:` URL (`URL.createObjectURL` doesn't exist there). |
| `components/hash-router/index.tsx`                         | Web renders the editor tabs from the hash router; desktop mounts them in its layout and resolves hash routes once the database host is ready.                                                                                         |
| `components/importer/components/file-provider-handler.tsx` | Web takes files from react-dropzone and hashes them with hash-wasm; desktop picks files through @platform.                                                                                                                            |
| `components/lightbox/index.tsx`                            | Web's viewer is DOM (document listeners, body classes, touch and page coordinates); desktop uses the kit's pointer events.                                                                                                            |
| `components/note/index.tsx`                                | Web styles with theme-ui's `useThemeUI` and `alpha`; desktop uses the kit's data colours and opens and prints through @platform.                                                                                                      |
| `components/pdf-preview/index.tsx`                         | Web uses @react-pdf-viewer (DOM, canvas, its stylesheet); desktop uses the kit's PDF viewer.                                                                                                                                          |
| `components/publish-view/index.tsx`                        | Web binds the form with react-hook-form; desktop keeps it in local state.                                                                                                                                                             |
| `components/theme-provider/index.tsx`                      | Web writes the theme into a style element, a theme-color meta and the html element; desktop has no document.                                                                                                                          |
| `components/title-bar/index.tsx`                           | Desktop draws the kit's TitleBar and its window controls; web draws no title bar, so it has no file here.                                                                                                                             |
| `components/virtualized-table/index.tsx`                   | Web renders real `<tr>` rows in a TableVirtuoso for the attachments dialog; desktop's uses flex rows in the kit's Virtuoso.                                                                                                           |
| `dialogs/attach-files-dialog.tsx`                          | Web compresses DOM Files with p-queue; desktop handles PickedFiles with the platform's image compressor.                                                                                                                              |
| `dialogs/attachments-dialog.tsx`                           | Web uses TableVirtuoso's table props and a donut chart; desktop's TableVirtuoso has no table props.                                                                                                                                   |
| `dialogs/buy-dialog/paddle.tsx`                            | Web embeds Paddle.js checkout (iframe, window messages); desktop shows checkout in the kit's WebView.                                                                                                                                 |
| `dialogs/command-palette/command-palette-dialog.tsx`       | Web uses react-virtuoso's GroupedVirtuoso and `<b>` highlights; desktop the kit's Virtuoso.                                                                                                                                           |
| `hooks/use-drag-handler.ts`                                | Web checks drag bounds on DOM elements; desktop's host reports enter and leave itself.                                                                                                                                                |
| `interfaces/key-store.ts`, `interfaces/key-value.ts`       | Each keeps the key storage it has always written: web IndexedDB with CryptoKey objects, desktop the platform's kvStore and safeStorage. Data written before the move must open unchanged.                                             |
| `views/app-lock.tsx`                                       | Web detects idle time from DOM activity events; desktop has none and reveals its window.                                                                                                                                              |
| `views/checkout.tsx`, `views/payments.tsx`                 | Web runs Paddle's checkout (and posts to the mobile webview bridge); desktop can't run Paddle.js.                                                                                                                                     |

## The editor: shared, and what stays per target

The shell (tabs, title box, footer, toolbar, table of contents, search,
attachment progress, drop zone, scroll and sync handling, the toolbar
settings and note-linking dialogs) lives once in `app/src/components/editor/`
and the dialogs and `common/toolbar-*` it uses. It talks to an engine only
through the kit's `EditorSurface` contract (`app/EDITOR.md`). What stays per
target, and why:

| Per target                                                                                                           | Why                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `components/editor/surface.tsx`                                                                                      | The engine import (`@notesnook/editor` vs `@notesnook/editor-native`) and the controller construction: Tiptap's `useEditor` on web, the native view's props and handle on desktop. |
| `web/.../tiptap.tsx`, and the web `utils/web-extension-*.ts`, `utils/*.worker.ts`                                    | Tiptap's extensions, schema and DOM needs (`ProseMirror` view, `window` selection, CSS), and web's extension server and clipper, which exist only in a browser.         |
| `desktop/.../{host-actions,use-host-actions,use-denied-permissions,attachment-temp}.ts`, `utils/note-statistics.ts`, `utils/replace-date-time.ts` | The native editor asks its host for what Tiptap does inside itself (counts, date/time placeholders, plan-denied commands, attachment temp files). The attachment actions themselves are shared (`components/editor/attachment-actions.ts`). |
| `components/editor/preview-document.ts`                                                                              | Blob URL (web) against `data:` URL (the native viewer has no `URL.createObjectURL`).                                                                                      |

The editor contract suite (`app/e2e/editor-contract.ts`) is one list of cases
(load, edit, save, undo, search, table of contents, attach) over an
`EditorDriver`; `web/__e2e__/editor-contract.test.ts` and
`desktop/desktop/e2e/editor-contract.e2e.ts` each implement the driver. A case
the driver can't do is skipped with its reason, not passed: the native body
can't be typed into or read through the test driver yet, and attaching needs
a signed-in account on both.

## Web-only files (`web/src`)

| Path                                                                                             | Why                                                                                                                      |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `index.ts`, `index.html`, `polyfills.ts`, `global.d.ts`, `app.css`                               | The page, its entry and its globals.                                                                                     |
| `service-worker*.ts`                                                                             | The service worker and its registration.                                                                                 |
| `platform/**`                                                                                    | Web's implementation of the `@platform` services.                                                                        |
| `common/sqlite/**`, `interfaces/{file-store,fs,storage,nncrypto,nncrypto.worker,opfs.worker}.ts` | wa-sqlite on OPFS/IndexedDB, the OPFS file store and the crypto worker behind web's platform.                            |
| `utils/*.worker.ts`, `utils/web-extension-*.ts`                                                  | Workers and the web clipper bridge.                                                                                      |
| `utils/data-transfer.ts`, `utils/html.ts`                                                        | DOM drag images and HTML helpers only web's per-target code uses.                                                        |
| `utils/service-worker-version.ts`                                                                | Asks a waiting service worker which version it would install; the version itself is shared (`app/src/utils/version.ts`). |
| `components/editor/tiptap.tsx`                                                                   | The Tiptap editor.                                                                                                       |
| `components/pdf-preview/links-plugin.tsx`                                                        | Part of web's PDF viewer.                                                                                                |
| `components/announcements/body.jsx`, `components/auth-container/index.jsx`                       | Laid out with CSS grid and window links; desktop has its own `.tsx`.                                                     |
| `re-exports/react-qrcode-logo.ts`                                                                | Lazy QR code import.                                                                                                     |
| `assets/**`                                                                                      | The image and font files Vite bundles.                                                                                   |

## Desktop-only files (`desktop/src/app`)

| Path                                                                                                                                                                               | Why                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `**/*.generated.ts`                                                                                                                                                                | Icons, illustrations and images generated by `tools/gen-assets.mjs`; the GPUI host can't import asset files.                   |
| `boot.ts`, `demo.tsx`, `platform-smoke.tsx`, `otp-harness.tsx`, `recovery-key-harness.tsx`, `error-boundary-harness.tsx`, `utils/startup.ts`, `utils/migration-overlay.ts`         | Native start-up (database host, key store, Electron database migration) and its status screens.                                |
| `dev/**`                                                                                                                                                                           | Developer tools for the native host.                                                                                           |
| `components/svg-image/index.tsx`                                                                                                                                                   | Draw the generated glyphs and images; web uses @mdi/react, `<img>` and an SVG sprite.                                          |
| `components/editor/{attachment-temp,host-actions,use-host-actions,use-denied-permissions}.ts`, `utils/note-statistics.ts`, `utils/replace-date-time.ts`, `common/toolbar-data.test.ts` | The native editor's host bridge, counts, date/time placeholders and toolbar icons; Tiptap does these inside the editor on web. |
| `components/unlock-screen/index.tsx`, `components/window-reveal.tsx`                                                                                                               | The native lock screen (keychain) and showing the window once drawn.                                                           |
| `components/announcements/body.tsx`, `components/auth-container/index.tsx`                                                                                                         | Flex layouts of what web lays out with CSS grid.                                                                               |
| `dialogs/components/**`                                                                                                                                                            | Stand-ins for what web's per-target dialogs draw with raw HTML (date input, markdown, radio, anchored popover, field).         |
| `dialogs/desktop-bridge.ts`                                                                                                                                                        | The desktop bridge web's Electron code used.                                                                                   |
| `hooks/use-escape.ts`, `utils/{clipboard,fullscreen,page-visibility,secure-random}.ts`, `utils/data-transfer.tsx`, `common/not-implemented.ts`                                     | Helpers only desktop's per-target files use.                                                                                   |
| `**/*.test.ts`                                                                                                                                                                     | Desktop's unit tests of desktop code.                                                                                          |
