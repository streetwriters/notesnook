# HQ su Cloudflare Pages

## Versione e pubblicazione

Il numero e il nome visualizzati nel diario e nel pannello provengono da
`apps/web/src/common/appo-version.ts` e dall’elenco in `appo-codenames.ts`.
Per preparare una nuova release eseguire `npm run release:hq:next`.
Il comando incrementa il numero, sceglie il nome corrispondente e genera
la cartella `build/hq-<versione>`. Registrare il cambio di versione su Git
prima della build definitiva. Per ricostruire la versione corrente usare
`npm run build:hq -- <cartella-vuota>`.

Caricare il contenuto della cartella generata nel progetto Pages
`digireale-hq`. Il collegamento dal pannello apre `/hq?app=1`, che
serve la pagina corrente anche quando il browser conserva una copia offline.

Progetto di produzione digireale-hq, pubblicazione diretta. Il progetto appojournal e il database appojournal-sync appartengono a io e non devono essere usati per HQ.

- https://hq.digireale.com/hq è la pagina autonoma Gestione utenti. Inizialmente usa le credenziali del diario. Dopo il recupero via email, la gestione utenti richiede la nuova password separata su /hq. Il link è monouso e scade in 15 minuti. Ogni accesso sostituisce la sessione del pannello precedente. La sessione amministrativa è distinta da quella del diario e dura 15 minuti. Il pulsante Esci la revoca. Il diario rimane disponibile alla radice.
- Per ricompilare il pannello dalla radice del progetto usare node_modules/.bin/esbuild apps/web/hq/admin.js --bundle --platform=browser --format=esm --minify --outfile=apps/web/build/hq-admin-v3.js e copiare apps/web/hq/index.html in apps/web/build/admin-panel.html. Il service worker deve escludere /hq e /hq/ dalla navigazione offline.
- D1 europeo digireale-hq-sync collegato con nome DB in produzione. Le tabelle vengono inizializzate al primo utilizzo. R2 disattivato. Gli allegati non vengono sincronizzati. Gli avvisi di accesso restano disattivati.
- L’utente sceglie New on this device e poi Online. La registrazione richiede la verifica email. I nuovi account online rimangono in attesa. La sospensione invalida le sessioni senza cancellare i dati locali o remoti.
- Resend usa MAIL_FROM e il segreto RESEND_API_KEY configurati in Pages. Il progetto non riutilizza credenziali di io.
- Account amministratore già configurato. La password temporanea non è più valida.
- Per aggiornamenti ricompilare il frontend come da README e generare _worker.js con node_modules/.bin/esbuild servers/sync/pages-hq.ts --bundle --format=esm --platform=browser --outfile=apps/web/build/_worker.js. Mantenere _headers e _routes.json nella radice di distribuzione. Il contenuto di _routes.json è riportato sotto. Escludere le mappe di origine, le credenziali e ogni altro file locale. Pubblicare il contenuto della cartella build come ZIP in produzione nel solo progetto digireale-hq.

```json
{"version":1,"include":["/api/*","/hq","/hq/"],"exclude":[]}
```

## DNS

CNAME hq.digireale.com verso digireale-hq.pages.dev con TTL 7200. I due record precedenti, salvati per un eventuale ripristino coordinato con l’hosting, erano i seguenti.

```text
hq.digireale.com. 7200 A 69.72.244.102
hq.digireale.com. 7200 TXT "v=spf1 +a +mx +ip4:192.250.229.18 include:spf.mysecurecloudhost.com ~all"
```

Il database MySQL napoliin_hq della prova cPanel non è collegato a questa installazione.

## Quaderni e backup

Sul telefono, dall’editor torna alla lista e apri il menu ☰. Scegli **Quaderni e backup**. Il gestore lavora nel diario attivo e usa gli stessi dati dell’albero. Per passare a un altro diario usa il selettore del diario. Le cartelle si aprono con un tocco. Dal menu ••• puoi aprire la copertina, rinominare, esportare o spostare un elemento. Scegli la destinazione e conferma con **Sposta qui**.

**Backup diario** comprende le cartelle, le copertine, le note e le sottonote dell’albero corrente. Per un solo ramo scegli **••• → Esporta**. I file allegati, la cronologia, il cestino, le impostazioni e le credenziali non sono inclusi. L’esportazione si interrompe se incontra contenuti bloccati o non disponibili. Conserva la password del file separatamente. La reimpostazione della password del pannello non sblocca un backup.

Il formato predefinito .appo contiene OPML 2.0 UTF-8 cifrato sul dispositivo. Usa una busta JSON versione 2 con salt da 16 byte, IV da 12 byte e content in Base64, PBKDF2-SHA256 con 600000 iterazioni e AES-256-GCM. L’alternativa .opml è leggibile in chiaro. Gli attributi text e _note riportano titolo e testo semplice. _kind="folder" distingue le cartelle e _html conserva il testo formattato compatibile, ripulito in fase di importazione.

Il pulsante **Carica backup** ripristina la struttura in un nuovo quaderno .appo e lo apre dopo lo sblocco. Con un account connesso, il salvataggio online è proposto per primo, con alternativa locale. L’opzione **Importa** nel gestore dell’albero importa in una nuova cartella del quaderno corrente. Sono accettati anche i backup JSON Appotree supportati in precedenza. Se un’importazione si interrompe durante la scrittura, controlla la cartella creata prima di riprovare.

La versione 1.13 «Fiducia» propone la configurazione online. Il menu Quaderni distingue Online e Locali. Un nuovo accesso riapre il quaderno online usato più recentemente; si può selezionare un quaderno locale nella sessione corrente. L’attivazione dell’account richiede l’approvazione dell’amministratore.
