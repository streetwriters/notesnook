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
| Username | Yes |
| Password | Never sent. The device sends an auth key derived with Argon2id; the server keeps only `SHA-256(server_salt : auth_key)` |
| Encryption key | Never sent |
| Key bundle (the data key, wrapped by the password key and by the recovery key) | No, ciphertext |
| Recovery key | Never sent. Like the password, only a derived key's salted hash is kept |
| Notes, notebooks, tags, settings | No, opaque ciphertext under random ids |
| Attachments | No, opaque blobs in R2 |
| Sizes, write times, number of items | Yes |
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
* **Files.** `PUT|GET|DELETE /api/files/:id`, up to 50 MB each.
* **Account.** `GET /api/account`, `PUT /api/account/password` (re-wraps
  the key bundle and signs out other devices), `DELETE /api/account`
  (deletes everything, including files).
* **Limits.** 250 MB per account by default (`QUOTA_BYTES`), 10 failed
  sign-ins per username and 30 per IP every 15 minutes, 5 sign-ups per IP
  per hour. Set `REGISTRATION_OPEN=false` to stop new sign-ups.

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

## Develop and test

```sh
cd servers/sync
npm install
npm run dev        # local server with a local D1 and R2 on :8788
npm test           # in a second terminal
npm run typecheck
```
