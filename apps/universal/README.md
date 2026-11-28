# apps/universal

All client code of Notesnook lives here, as three folders:

```
apps/universal/
  app/       @notesnook/app: code shared by both clients, plus the @platform contracts
  web/       @notesnook/web: the web app (Vite, DOM, theme-ui, service worker)
  desktop/   @notesnook/desktop-native: the native app (React Native 0.87 on GPUI, Metro, Rust host)
```

Each folder has its own `package.json` and `node_modules`, installed by
`scripts/bootstrap.mjs`, so web never installs React Native or GPUI and native
never installs theme-ui or Vite. (`apps/desktop` is the old Electron shell; it
is not part of this folder.)

## `app/`

`@notesnook/app` is consumed from source: there is no build step and the clients
do not depend on it through `node_modules`. It holds the contracts of the
platform services (`app/src/platform`, imported as `@platform` and
`@platform/*`; each client maps that name to its own implementation, web in
`web/src/platform`, native in `desktop/src/targets/desktop/platform`) and the
app code both clients run: views, dialogs, components, stores, hooks,
navigation and utils. Both clients take their UI building blocks from
`@notesnook/ui-kit` (`packages/ui/src/kit`).

`app/src` is laid over each client's app folder (`web/src`,
`desktop/src/app`) as one tree: a relative import resolves in the importer's
own folder first, then at the same path in the other, and a package import
from shared code resolves from the client's `node_modules`.
`app/tools/overlay.cjs` does this for Vite and Metro, `rootDirs` plus `paths`
in each client's `tsconfig.json` for TypeScript; after sharing a file, run
`node app/tools/sync-tsconfig-paths.mjs` here (with `--check` it only reports) to add
the `paths` entries for packages it newly imports. What stays per target, and
why, is listed in `app/SHARING.md`.

`app/` must run on both clients, so it may not use DOM globals (`window`,
`navigator`…), `react-native`, `@react-native-gpui/*`, theme-ui or Vite, and
`document` only as `getElementById`, `querySelector` or `activeElement` (the
members desktop's kit has). `app/.eslintrc.js` enforces this
(`npm run lint:universal:app` from the repo root) and `app/tsconfig.json` has
no DOM lib (`npm run tx universal:app:tsc`).

## Commands (from the repo root)

| What               | New name                                                           | Old name (alias)                      |
| ------------------ | ------------------------------------------------------------------ | ------------------------------------- |
| Web build          | `npm run tx universal:web:build`                                   | `npm run tx web:build`                |
| Web dev server     | `npm run tx universal:web:start`                                   | `npm run tx web:start`                |
| Native type-check  | `npm run tx universal:desktop:tsc`                                 | `npm run tx desktop-native:tsc`       |
| Native unit tests  | `npm run tx universal:desktop:test:unit`                           | `npm run tx desktop-native:test:unit` |
| Run the native app | `npm run tx universal:desktop:desktop`                             | `npm run start:desktop-native`        |
| Install a client   | `npm run bootstrap -- --scope=universal-web` / `universal-desktop` | `--scope=web` / `desktop-native`      |
