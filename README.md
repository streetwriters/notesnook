<p align="center">
<img src="./resources/appojournal-icon.png" alt="Appojournal logo" width="100" />
</p>

<h1 align="center">Appojournal</h1>
<h3 align="center">A private journal that stays encrypted on your device.</h3>
<p align="center"><a href="https://appojournal.pages.dev">Demo</a> | <a href="./SECURITY.md">How it protects you</a></p>

## What it is

Appojournal is a free, open source journal that runs in your web browser. Everything you write is encrypted on your own device and locked with a passphrase only you know. By default there is no account and no cloud: your entries never leave the device. If you want the same journal on several devices, you can turn on **end-to-end encrypted online sync**. If someone steals your laptop or phone, they can't read your journal.

- **Passphrase lock on first launch.** You can't open the app without one, and it can't be turned off.
- **Strong encryption at rest.** Entries live in an encrypted database in your browser. The key is protected by your passphrase, stretched with Argon2id.
- **Locks itself.** After 5 minutes of inactivity (configurable), and optionally as soon as you switch tabs. Locking wipes the unlocked data from memory.
- **Local only, or synced: you choose.** In local mode nothing leaves your device. With online sync, entries are encrypted on the device first, so the server only stores data it can't read. A strict browser security policy blocks every connection to other servers.
- **Write every day.** The **Today** button opens today's entry, and every entry is kept in your Journal, one per day.

Read [SECURITY.md](./SECURITY.md) for a plain-language explanation of how your journal is protected and what the limits are.

> **There is no password reset.** If you forget your passphrase, your journal can't be recovered by anyone, including us. Export backups from Settings → Backup & export.

## Try it

Open the demo at **[appojournal.pages.dev](https://appojournal.pages.dev)**. Anything you write there is stored only in your own browser, encrypted with your passphrase.

## Build it yourself

Requirements: Node.js 22 and npm.

```bash
npm ci --ignore-scripts
node scripts/bootstrap.mjs --scope=web
npm run build:web          # output: apps/web/build
npm run start:web          # development server
```

### Deploy to Cloudflare Pages

- Build command: `npm ci --ignore-scripts && node scripts/bootstrap.mjs --scope=web && npm run build:web`
- Build output directory: `apps/web/build`
- Environment variable: `NODE_VERSION=22`

The security headers, including the Content-Security-Policy, are in `apps/web/public/_headers`, which Cloudflare Pages applies automatically. If you host elsewhere, serve the same headers.

Online sync is optional. To offer it, add a D1 database binding named `DB` to the Pages project (and, later, an R2 bucket named `FILES` for attachments). See [`servers/sync/README.md`](./servers/sync/README.md).

## Credits and license

Appojournal is a fork of [Notesnook](https://github.com/streetwriters/notesnook) by Streetwriters (Private) Limited, and is distributed under the same license, the [GNU General Public License v3.0 or later](./LICENSE). Appojournal is not affiliated with or endorsed by Notesnook or Streetwriters. "Notesnook" is their trademark.

The fork keeps only the web app. The mobile, desktop and server code inherited from upstream is not maintained here.
