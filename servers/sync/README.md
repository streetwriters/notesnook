# Appojournal sync server

Optional, end-to-end encrypted sync for Appojournal. It runs as a
Cloudflare Pages Function next to the web app, so the app talks to its own
origin (`/api/...`) and the Content Security Policy can stay
`connect-src 'self'`.

The server only ever stores ciphertext made on the device. It cannot read
notes, titles, notebooks, tags or attachments.

## What the server stores

| Data | Readable by the server? |
| --- | --- |
| Account name (an e-mail address; older accounts may have a username) | Yes |
| Password | Never sent. The device sends an auth key derived with Argon2id; the server keeps only `SHA-256(server_salt : auth_key)` |
| Encryption key | Never sent |
| Key bundle (the data key, wrapped by the password key and by the recovery key) | No, ciphertext |
| Recovery key | Never sent. Like the password, only a derived key's salted hash is kept |
| Notes, notebooks, tags, settings | No, opaque ciphertext under random ids |
| Attachments | No, opaque blobs in R2 |
| Journal names | No, encrypted; each journal (space) has a random id |
| Sizes, write times, number of items | Yes |
| Public key for sharing | Yes (it is public) |
| Private key for sharing | No, encrypted with the data key |
| Who shares which journal with whom, and the permission | Yes |
| A journal's key, for each person it is shared with | No, sealed to that person's public key |
| IP address | Only as a keyed hash, for up to one hour, for rate limiting |

## How it works

* **Sign-up / sign-in.** `GET /api/auth/params` returns the user's random
  salt and the Argon2id parameters (unknown usernames get a stable fake salt,
  so the endpoint does not reveal who has an account). The device derives an
  auth key and an encryption key from the password and sends only the auth
  key to `POST /api/auth/register` or `POST /api/auth/login`, which return a
  session token (30 days).
* **Recovery.** At sign-up the device makes a random recovery key and shows
  it once. `POST /api/auth/recover` signs in with a key derived from it, and
  the device then sets a new password with `PUT /api/account/password`,
  using the recovery key in place of the old password.
* **Sync.** Each account has a change log. `POST /api/sync/push` stores up to
  100 items `{ id, data }` (data `null` marks a deletion) and gives each the
  next sequence number. `GET /api/sync/pull?since=N` returns everything
  newer than `N`. Conflicts are resolved on the device.
* **Journals (spaces).** One account can hold up to 50 journals.
  `GET /api/spaces` lists them, `PUT /api/spaces/:id` saves a journal's
  encrypted name, `DELETE /api/spaces/:id` (needs the auth key again)
  deletes a journal and its items. Push and pull take `?space=ID`; without
  it they use the first journal, so older apps keep working.
* **Sharing.** Each account has an ECDH P-256 key pair: the public key is
  stored as is, the private key encrypted with the data key
  (`PUT /api/account/keys`, once). A shared journal has its own random key,
  kept in its encrypted details. To invite someone, the owner looks up their
  public key (`GET /api/users/key?email=`) and stores the journal key sealed
  to it (`POST /api/spaces/:id/shares` with `{ email, role, keyBox }`). The
  invited account sees it in `GET /api/shares` and accepts with
  `POST /api/shares/accept` (or declines/leaves with `/api/shares/leave`).
  Members push and pull with `?owner=EMAIL&space=ID`; the server checks the
  share and refuses pushes from read-only members (`403 read_only`). Removing
  someone (`DELETE /api/spaces/:id/shares?email=`) is followed by a new key:
  `POST /api/spaces/:id/reset` empties the journal on the server and raises
  its `epoch`, the owner uploads it again with the new key and reseals it to
  the remaining members. Requests with an old `epoch` get `409
  journal_rekeyed`, and the device fetches the new key. Both sides can show a
  **security code** (SHA-256 of the public key, 20 digits) to compare, so a
  server that swapped keys would be noticed.
* **Files.** `PUT|GET|DELETE /api/files/:id`, up to 50 MB each.
* **Account.** `GET /api/account`, `PUT /api/account/password` (re-wraps
  the key bundle and signs out other devices), `DELETE /api/account`
  (deletes everything, including files).
* **Limits.** 250 MB per account by default (`QUOTA_BYTES`), 10 failed
  sign-ins per username and 30 per IP every 15 minutes, 5 sign-ups per IP
  per hour (`REGISTER_PER_HOUR`). Set `REGISTRATION_OPEN=false` to stop new sign-ups.

The tables are created automatically on first use.

## Set up on Cloudflare Pages

1. In the Cloudflare dashboard, open **Storage & Databases → D1** and create
   a database (any name, e.g. `appojournal-sync`).
2. Optional, needed for attachments: open **R2** and create a bucket (e.g.
   `appojournal-files`). R2 asks for a payment method even on the free plan.
3. Open the Pages project → **Settings → Bindings** and add:
   * D1 database, variable name `DB`, the database from step 1
   * R2 bucket, variable name `FILES`, the bucket from step 2
4. Redeploy (or push to the production branch).
5. Check `https://<your-site>/api/health`: it should show `"sync": true`.

Without the `DB` binding the app still works in local-only mode, and
`/api/*` answers `503 sync_not_configured`.

## Optional: verify e-mail addresses

With `MAIL_FROM` (a sender on a domain verified in Resend, e.g.
`Appojournal <noreply@digireale.com>`) and `RESEND_API_KEY`, new accounts
and changes of e-mail need a 6-digit code sent to the address
(`POST /api/auth/email-code`, then `emailCode` in the request). Codes are
stored only as an HMAC, last 15 minutes and allow 5 tries. Without these
variables sign-up works without a code. `/api/health` shows `verifyEmail`.

## Optional: an admin account

`ADMIN_EMAIL` names the admin (comma-separated for several). The admin can
list accounts (e-mail, creation date, journals, space used) with
`GET /api/admin/users` and delete one with `DELETE /api/admin/users?email=`.
The admin cannot read any journal.

The admin account is created by its owner on first access: set the secret
`ADMIN_TEMP_PASSWORD`, then on the app's start screen sign in with the admin
e-mail and that password. `POST /api/auth/first-access` checks it and returns
a 30-minute setup token; the app asks for a new password at once and creates
the account with it (keys made on the device, recovery key shown). The
temporary password is never the account's password and stops working once
the account exists; remove the secret afterwards.

## Optional: e-mail alert on every sign-in

The site owner can get an e-mail each time the app is unlocked with the
passphrase, and each time someone signs in to (or creates) a sync account.
The e-mail says what happened, the username (for sync), the browser and
system, the IP address with an estimated place, and the time. It never
contains journal content. Alerts are off unless both variables below are set.

1. Create a free account at [Resend](https://resend.com) (3,000 e-mails a
   month). Without a domain of your own, Resend only delivers to the address
   you signed up with, which is fine for alerts to yourself.
2. In Resend, create an API key with "Sending access".
3. In the Pages project → **Settings → Variables and Secrets**, add:
   * `ALERT_EMAIL_TO` (text): where alerts go, e.g. `you@example.com`
     (comma-separated for more than one)
   * `RESEND_API_KEY` (secret): the key from step 2
   * optional: `ALERT_EMAIL_FROM` (needs a domain verified in Resend;
     default `Appojournal <onboarding@resend.dev>`), `ALERT_TIMEZONE`
     (default `Europe/Rome`)
4. Redeploy. `https://<your-site>/api/health` should show `"alerts": true`.

To stop anyone from flooding the inbox, `POST /api/alerts/unlock` is capped
at 10 alerts per IP and 60 in total per hour. Failed attempts send nothing.

Privacy trade-off: with alerts on, every unlock makes the app call the
site's own server once, so the server (and Resend) learn the IP and time of
each unlock. Nothing is sent when alerts are off, or when the device is
offline, and the unlock never waits for it.

## Develop and test

```sh
cd servers/sync
npm install
npm run dev        # local server with a local D1 and R2 on :8788
npm test           # in a second terminal

# e-mail alerts, against a fake Resend started by the test itself:
npm run dev:alerts
ALERTS=1 npm test
npm run typecheck
```
