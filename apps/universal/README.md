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
do not depend on it through `node_modules`. Today it holds the contracts of the
platform services (`app/src/platform`, imported as `@platform` and
`@platform/*`); each client maps that name to its own implementation (web in
`web/src/platform`, native in `desktop/src/targets/desktop/platform`). Both
clients also take their UI building blocks from `@notesnook/ui-kit`
(`packages/ui/src/kit`), so the same app code runs on either.

`app/` must run on both clients, so it may not use DOM globals (`window`,
`document`, `navigator`…), `react-native`, `@react-native-gpui/*`, theme-ui or
Vite. `app/.eslintrc.js` enforces this (`npm run lint:universal:app` from the
repo root) and `app/tsconfig.json` has no DOM lib (`npm run tx universal:app:tsc`).

## Commands (from the repo root)

| What                    | New name                                  | Old name (alias)                   |
| ----------------------- | ----------------------------------------- | ---------------------------------- |
| Web build               | `npm run tx universal:web:build`          | `npm run tx web:build`             |
| Web dev server          | `npm run tx universal:web:start`          | `npm run tx web:start`             |
| Native type-check       | `npm run tx universal:desktop:tsc`        | `npm run tx desktop-native:tsc`    |
| Native unit tests       | `npm run tx universal:desktop:test:unit`  | `npm run tx desktop-native:test:unit` |
| Run the native app      | `npm run tx universal:desktop:desktop`    | `npm run start:desktop-native`     |
| Install a client        | `npm run bootstrap -- --scope=universal-web` / `universal-desktop` | `--scope=web` / `desktop-native` |
