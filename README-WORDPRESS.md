# Appojournal su WordPress

## Distribuzione

Il plugin in `deploy/wordpress/appojournal.php` risponde soltanto a
`/software/appojournal/`. La pagina presenta il diario locale, l’accesso
all’installazione HQ e il download del sorgente. Il diario locale conserva i
dati nel browser dell’origine WordPress. I dati di HQ appartengono a un’origine
diversa e si trasferiscono tramite backup del quaderno.

La build WordPress disabilita la sincronizzazione e la registrazione del service
worker. Non richiede accesso a D1, Resend o agli account HQ. Il plugin non modifica
le pagine WordPress, gli utenti o le impostazioni del sito. La disattivazione
rimuove la pagina del progetto. I quaderni del browser restano sul dispositivo.

## Compilazione

Servono Node.js 22, npm, Git, tar e zip. Dalla radice del repository

```bash
npm ci --ignore-scripts
node scripts/bootstrap.mjs --scope=web
npm ci --prefix servers/sync --ignore-scripts
node scripts/build-wordpress.mjs /percorso/cartella-vuota
```

Lo script genera `appojournal/` con il frontend, il plugin e `source.zip`.
Creare un archivio ZIP della cartella `appojournal` e caricarlo da
WordPress → Plugin → Aggiungi plugin → Carica plugin. Conservare una copia
della versione precedente per il ripristino.

Lo script usa i file registrati in Git per l’archivio sorgente. Registrare le
modifiche prima della build. Esclude i file di ambiente e le chiavi e sostituisce
l’indirizzo amministrativo di produzione con la configurazione `ADMIN_EMAIL`
nell’esportazione. Il codice HQ esportato richiede questo binding.

## Guida al codice

| File | Responsabilità |
| --- | --- |
| `deploy/wordpress/appojournal.php` | Instradamento della pagina, download e intestazioni di sicurezza |
| `scripts/build-wordpress.mjs` | Build isolata e preparazione del sorgente distribuibile |
| `apps/web/vite.config.ts` | URL relativi degli asset e flag della build WordPress |
| `apps/web/src/common/appo-version.ts` | Versione e disponibilità dei quaderni online |
| `apps/web/src/common/journals.ts` | Catalogo e selezione dei quaderni |
| `apps/web/src/common/appotree-io.ts` | Importazione, esportazione e cifratura OPML |
| `apps/web/src/components/editor` | Editor, inserimento APPO e data sulla riga |
| `apps/web/src/utils/mobile-viewport.ts` | Adeguamento dell’interfaccia alla viewport mobile |
| `servers/sync` | API HQ, account, condivisioni e backup D1 |
| `README-HQ.md` | Architettura completa, cronologia e lavori aperti |

I commenti accanto al codice spiegano i vincoli di sicurezza e i punti di
estensione. Prima di cambiare il formato dei backup verificare la compatibilità
con i file precedenti. Prima di collegare la versione WordPress a un servizio
online definire autenticazione, origine autorizzata, CORS e gestione dei dati
con un ambiente di prova separato.

## Verifiche consigliate

Aprire la pagina del progetto, scaricare il sorgente e avviare il diario locale.
Creare un quaderno di prova, aggiungere una cartella e una nota, esportare un
backup e importarlo in un nuovo quaderno. Verificare anche la tastiera e
l’intestazione su iPhone e Pixel. La sincronizzazione online e il pannello
amministrativo si verificano su HQ.

## Licenza

Il progetto deriva da Notesnook di Streetwriters (Private) Limited.
Conservare gli avvisi di copyright e la licenza GNU GPL v3 o successiva.
