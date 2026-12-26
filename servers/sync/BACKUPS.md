# Backup HQ

The admin page at `/hq` can set the interval, retention count, create a
snapshot manually and download a selected snapshot. The initial setting is
5 hours and 7 copies for new installations. The scheduler checks once an hour. Its last heartbeat
is shown in the panel.

The snapshots contain encrypted sync items, encrypted journal metadata,
wrapped account keys and encrypted sharing information. They exclude
password verifiers, sessions and R2 attachments. Deleting an account or
journal also removes its corresponding snapshot records. Snapshots live in
the HQ D1 database and share its storage and query quotas.

Deploy `backup-worker.ts` as a separate Cloudflare Worker with the same D1
binding as the HQ Pages project. Copy `backup-worker.wrangler.toml.example`
to a Wrangler configuration and fill in the existing database name and ID.
The example disables public URLs and schedules the Worker hourly. It records
the scheduled time after a successful automatic backup, so manual copies do
not reset the automatic schedule. A Cloudflare
dashboard deployment can use the same D1 binding and cron expression
`0 * * * *`. No R2 bucket is required.

The panel lists available snapshots using the Italian date and time as
`DD-MM-YYYY-HH-mm.appobackup`. The browser encrypts each downloaded archive with the password supplied in
the panel. Keep that password separately. The file format is `.appobackup`
and contains authenticated AES-256-GCM frames with a PBKDF2-SHA256 key
derived using 600,000 iterations. The file contains NDJSON records and a
final integrity marker. To extract the encrypted sync records offline, run

    node decrypt-backup.mjs archive.appobackup records.ndjson

The utility prompts for the archive password. The extracted file contains
account identifiers and encrypted application records. Keep it private.
Restoring records to a live database requires a separate, controlled
procedure. The utility never modifies Cloudflare.

Keep downloaded copies outside D1 for recovery from database loss. Cloudflare
D1 Time Travel also provides its own point-in-time recovery within the
retention period of the plan.

## Export cifrato lato server (fix sicurezza 1)

- Download: `POST /api/admin/backups/:id/download` con password export (min 12) nel body JSON; il server cifra prima dell'export (APPOBK1, PBKDF2-HMAC-SHA256 600k, AES-256-GCM a frame con AAD, trailer SHA-256 interno). Nessun plaintext verso il browser.
- Step-up: sessione Panel fresca (login entro 5 minuti, scadenza residua >10 minuti); altrimenti `403 step_up_required` e nuovo login.
- Audit: tabella `backup_audit`, lettura `GET /api/admin/backups/audit`; eventi export e verifica restore (anche fallita).
- Restore dry-run: `POST /api/admin/backups/restore/verify` con file cifrato e header `x-backup-password`; decifra, verifica integrita e conteggi senza scrivere dati.
- Retention: snapshot programmati con keep_count esistente; verificare periodicamente con restore dry-run.
