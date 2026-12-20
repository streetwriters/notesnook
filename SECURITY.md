# How Appojournal protects your journal

This page explains, in plain language, what Appojournal does to keep your journal private, and what it can't protect against.

## The short version

Your journal is stored **in your browser**, **encrypted**, and the key to open it is locked with **your passphrase**. Without the passphrase, the stored data is unreadable. By default nothing is sent to any server. If you turn on **online sync**, your entries are encrypted on your device before they are uploaded, so the server only ever stores data it cannot read.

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

## Local only by default, optional encrypted sync

Out of the box Appojournal is **local only**: no account, no sync, no payments, analytics or announcements. The site sends a strict **Content-Security-Policy** (`connect-src 'self'`), so the browser itself refuses to connect to any other server, even if some leftover code tried to.

You can turn on **online sync** in Settings → Online sync, and turn it off again at any time. It is end-to-end encrypted:

1. Your account name is your **e-mail address** (it is how others find you to share a journal; it is not used for password resets) and you pick an **online password**. The password never leaves your device: Argon2id (64 MiB) and HKDF turn it into an *auth key*, which is sent to sign in, and an *encryption key*, which is not.
2. A random 256-bit **data key** encrypts every synced item (entries, notebooks, tags, settings), together with its type, before upload. The server stores it only wrapped by your encryption key and by your **recovery key**.
3. The **recovery key** is shown once when you create the account. With it you can set a new password if you forget yours. Without the password *and* the recovery key, nobody can open the online copy, including us.
4. Item ids are hashed with a key derived from the data key, so the server can't even tell which items belong together.
5. The sync server runs on the same site (`/api`), so the Content-Security-Policy stays `connect-src 'self'`.

What the sync server **can** see: your e-mail address, who you share journals with and with which permission, how many items you store and how big they are, when they change, and (as a keyed hash, for one hour, for rate limiting) your IP address. It cannot see any titles, text, notebooks, tags or attachments. The server code is in [`servers/sync`](./servers/sync); its README lists exactly what is stored.

**Writing from two devices.** While the app is open and visible it asks the server for news every 3 seconds, so a note open on two computers stays up to date. If both change the same note, the two texts are merged on the device, paragraph by paragraph; where both changed the same paragraph, both versions are kept. The fingerprints of earlier versions used for merging travel inside the encrypted item, so the server learns nothing new, only that the app is open.

**Several journals.** You can keep more than one journal (`Name.appo`), on the device and in your account. On the device each journal is a separate encrypted database with its own random key; those keys are stored locked by your passphrase, and removing a journal erases its key and its database. In your account each journal is a separate *space* with a random id; its name is encrypted with your data key, so the server sees only how many journals you have, not what they are called.

**Shared journals.** You can share an online journal with other accounts, by e-mail, as *read only* or *read and write*. A shared journal has its own random key. It is sealed (ECDH P-256 + AES-GCM) to each member's public key, so the server never has it. Each account shows a **security code** (Settings → Storage and sync); comparing codes with the other person, by phone or in person, proves that the server did not swap the keys. Removing a member gives the journal a new key, so they can't read what is written afterwards; a copy already on their device stays there. Read-only members are enforced by the server, which refuses their uploads.

**E-mail verification and admin.** The site can require a code sent to your e-mail before an account is created. The site's admin can see the list of accounts (e-mail, date, number of journals, space used) and delete an account, but, like the server, cannot read any journal.

Attachments (images, files) are not synced yet; they stay on the device where you added them.

Your **local passphrase** and auto-lock work the same in both modes. Signing out of sync keeps your entries on the device.

Exception, only if the site owner turns it on: **sign-in alerts**. After each unlock the app makes one call to its own site (`/api/alerts/unlock`, no content), and the site e-mails the owner the time, IP address and browser. See [servers/sync/README.md](servers/sync/README.md#optional-e-mail-alert-on-every-sign-in).

## What it can't protect against

Be honest with yourself about these limits:

- **A weak passphrase.** Argon2id slows guessing down, but a short or common passphrase can still be guessed. Use several random words.
- **A device that is already compromised.** Malware or a keylogger running while you type can see your passphrase and your entries.
- **An unlocked, unattended screen.** Until the idle timer runs out, anyone at your keyboard can read the journal. Lock it yourself with the lock button in the status bar.
- **The website you load it from.** A web app is only as trustworthy as the server that delivers its code. Use the official deployment or host your own build.
- **Losing data.** If you forget the passphrase, or clear the browser's site data, the journal on that device is gone. Export backups regularly, or use online sync.
- **A weak online password.** Someone who gets a copy of the server's database could try to guess it offline. Use a long, unique password, different from your local passphrase.

## Reporting a security problem

Please open a private security advisory on this repository (GitHub → Security → Report a vulnerability) rather than a public issue.
