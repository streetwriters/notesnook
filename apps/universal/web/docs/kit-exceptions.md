# Imports that bypass `@notesnook/ui-kit`

apps/universal/web takes its UI building blocks from `@notesnook/ui-kit`
(`packages/ui/src/kit/web`), not from the libraries the kit wraps:

| Library | Use instead |
| --- | --- |
| `@theme-ui/components` | `@notesnook/ui-kit` (`Box`, `Flex`, `Button`, `Text`, …: theme-ui's own components) |
| the primitives of `@notesnook/ui` (`Box`, `Flex`, `Button`, `Text`, `Input`, `Label`, `Link`, `Image`, …) | `@notesnook/ui-kit` |
| `react-virtuoso` | `@notesnook/ui-kit` (`Virtuoso`, `GroupedVirtuoso`, `TableVirtuoso` and their types) |
| `react-modal` | `import { Modal } from "@notesnook/ui-kit"` |

The other exports of `@notesnook/ui` (`MenuPresenter`, `PopupPresenter`,
`ScrollContainer`, `MenuItem` types…) have no kit equivalent on the web and
are still imported from `@notesnook/ui`.

## Files that still import the libraries directly

A file goes here when switching it is too large a change to make on its own;
each entry says why and what it needs.

| File | Imports | Why it stays |
| --- | --- | --- |
| _none_ | | Every file was switched (`node apps/universal/desktop/tools/web-kit-proof/index.mjs switch` plus the `@notesnook/ui` primitives). |

Check: `rg '"(@theme-ui/components|react-virtuoso|react-modal)"' apps/universal/web/src`
prints nothing but the files listed above.

## Browser calls that stay direct

Where app code still calls `window`, `navigator`, `document`, `alert` or a
library that wraps them, it is listed here with its reason. A call that a
service covers goes through the service instead. Paths are relative to `web/`.
The check is `rg -n "\b(window|navigator|document)\.|\balert\(|clipboard-polyfill|file-saver" src --glob '!**/platform/**'`:
its hits are the files below, plus the platform's own implementation.

| Where | Calls | Why it stays |
| --- | --- | --- |
| `src/service-worker-registration.ts`, `src/utils/version.ts`, `src/interfaces/file-store.ts` | `navigator.serviceWorker`, `window.caches`, `window.location` | Service worker registration, its update messages and the offline file cache. Nothing above the platform can replace them. |
| `src/index.html`, `src/polyfills.ts`, `src/bootstrap.tsx`, `src/utils/feature-check.ts` | `document.cookie`, `window.Buffer`, `window.isSecureContext`, `navigator.locks`, `window.indexedDB`, `window.WebAssembly`, `window.postMessage` | Boot-time checks and globals that run before any service exists, and the feature detection the environment service reports. |
| `src/common/sqlite/*`, `src/interfaces/opfs.worker.ts`, `src/interfaces/key-store.ts`, `src/interfaces/storage.ts`, `src/interfaces/nncrypto.ts`, `src/utils/web-extension-relay.ts` | `navigator.locks`, `navigator.storage`, `window.crypto.subtle`, `window` message and `beforeunload` listeners | Inside the database, safe-storage and crypto services (multi-tab locks, OPFS, WebCrypto key wrapping), or the clipper extension's message bridge. |
| `src/dialogs/recovery-key-dialog.tsx`, `src/views/recovery.tsx`, `src/dialogs/mfa/steps.tsx`, `src/common/export.ts`, `src/interfaces/fs.ts` | `file-saver` `saveAs` | Downloads of a finished Blob. The files service only offers a streamed write (stream-saver, through the service worker). Moving these is a change to the download path. |
| `src/dialogs/buy-dialog/paddle.tsx` | `window` `message` listener | Messages from the Paddle checkout frame. |
| `src/views/checkout.tsx` | `window.ReactNativeWebView.postMessage` | The mobile app's checkout WebView bridge. |
| `src/components/error-boundary/index.tsx` | `window` error listeners, `alert` | The crash screen reports errors from the page itself, so it must work when the services don't. |
| `src/app.tsx`, `src/root.tsx`, `src/index.ts`, `src/components/theme-provider`, `src/components/editor`, `src/components/list-container`, `src/components/lightbox`, `src/components/split-pane/sash.tsx`, `src/common/dialog-manager.tsx`, `src/common/attachments.tsx`, `src/dialogs/settings/index.tsx`, `src/dialogs/settings/components/customize-toolbar.tsx`, `src/utils/html.ts`, `src/utils/md.ts`, `src/utils/data-transfer.ts`, `src/hooks/use-media-query.ts` | `document` queries and listeners, `window.matchMedia` | DOM work: layout, focus, scrolling, drag images, theme colours and media queries. No service covers it. |
