<p align="center">
<img src="./resources/appojournal-icon.png" alt="Appojournal logo" width="100" />
</p>

<h1 align="center">Appojournal</h1>
<h3 align="center">A private journal that stays encrypted on your device.</h3>
<p align="center"><a href="https://appojournal.pages.dev">Demo</a> | <a href="./SECURITY.md">How it protects you</a></p>

Repository: https://github.com/informaticaetica/appoknox (branch `hq-fiducia`: https://github.com/informaticaetica/appoknox/tree/hq-fiducia)

## Appojournal HQ

Appojournal is a web journal derived from Notesnook. The HQ edition includes online journals, account approval, encrypted backups and a mobile tree interface.

Read the [HQ development and deployment guide](./README-HQ.md) for the architecture, release history, security boundaries and outstanding work.

## Access

- [Open the journal](https://hq.digireale.com/)
- [Administration](https://hq.digireale.com/hq)
- [Recover the current app entry](https://hq.digireale.com/hq?aggiorna=1)

## Build

See the [HQ guide](./README-HQ.md#preparare-una-distribuzione) for prerequisites and deployment instructions.

## 1.41 · Traguardo

See the [release notes](CHANGELOG.md) for notebook permissions, sharing indicators and per-device reading position. Build the web edition with `node scripts/build-hq.mjs` after installing the project dependencies.

Before deploying, set `ADMIN_EMAIL` explicitly for a designated administrator. There is no built-in administrator address. If using `FIRST_USER_ADMIN=true`, reserve the first registration with `ACTIVATION_TO` before exposing the instance publicly. Keep mail credentials in deployment secrets.

## Credits and license

Appojournal is a fork of [Notesnook](https://github.com/streetwriters/notesnook) by Streetwriters (Private) Limited. It is distributed under the [GNU General Public License v3.0 or later](./LICENSE). Appojournal is independent and is not affiliated with or endorsed by Notesnook or Streetwriters. Notesnook is their trademark.
