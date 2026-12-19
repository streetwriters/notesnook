# How Appojournal protects your journal

This page explains, in plain language, what Appojournal does to keep your journal private, and what it can't protect against.

## The short version

Your journal is stored **only in your browser**, **encrypted**, and the key to open it is locked with **your passphrase**. Without the passphrase, the stored data is unreadable. Nothing is sent to any server.

## What happens when you set your passphrase

1. Appojournal creates a random 256-bit key that encrypts the journal database.
2. Your passphrase is turned into a second key with **Argon2id** (3 passes, 64 MiB of memory). Argon2id is deliberately slow and memory-hungry, so someone who copies your data can't quickly try millions of guesses.
3. The database key is wrapped (encrypted) with that passphrase key, using AES key wrap, and only the wrapped version is saved.
4. Your passphrase itself is **never stored**.

When you unlock, the same steps run in reverse. A wrong passphrase simply fails to unwrap the key.

## What is encrypted on your device

- All entries, titles, tags, notebooks, attachments, history and settings stored in the app database.
- Which entries you had open (tabs and editor state).

What is **not** encrypted: layout preferences such as sidebar order, pane sizes and colour theme. These are stored in the browser's `localStorage` and contain no journal content. Cursor and scroll positions per entry are kept in memory only, never on disk.

## Locking

- The app locks after **5 minutes** without activity. You can shorten this, or choose "Immediately" to also lock whenever you switch away from the tab. The lock can't be turned off.
- Locking **reloads the app**, so the unlocked key and decrypted entries are wiped from memory, not just hidden.

## No servers, no tracking

Appojournal has no accounts, sync, payments, analytics or announcements. The site sends a strict **Content-Security-Policy** (`connect-src 'self'`), so the browser itself refuses to connect to any other server, even if some leftover code tried to.

Exception, only if the site owner turns it on: **sign-in alerts**. After each unlock the app makes one call to its own site (`/api/alerts/unlock`, no content), and the site e-mails the owner the time, IP address and browser. See [servers/sync/README.md](servers/sync/README.md#optional-e-mail-alert-on-every-sign-in).

## What it can't protect against

Be honest with yourself about these limits:

- **A weak passphrase.** Argon2id slows guessing down, but a short or common passphrase can still be guessed. Use several random words.
- **A device that is already compromised.** Malware or a keylogger running while you type can see your passphrase and your entries.
- **An unlocked, unattended screen.** Until the idle timer runs out, anyone at your keyboard can read the journal. Lock it yourself with the lock button in the status bar.
- **The website you load it from.** A web app is only as trustworthy as the server that delivers its code. Use the official deployment or host your own build.
- **Losing data.** If you forget the passphrase, or clear the browser's site data, the journal is gone. Export backups regularly.

## Reporting a security problem

Please open a private security advisory on this repository (GitHub → Security → Report a vulnerability) rather than a public issue.
