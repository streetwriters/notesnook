# Appojournal HQ

Appojournal è un diario ad albero per il browser, derivato da [Notesnook](https://github.com/streetwriters/notesnook). Il fork aggiunge un’esperienza di scrittura orientata ai quaderni, account approvati dall’amministratore, sincronizzazione cifrata e strumenti di backup. Questa guida descrive la linea HQ fino alla versione 1.26.

## Accessi

| Indirizzo | Funzione |
| --- | --- |
| [hq.digireale.com](https://hq.digireale.com/) | Diario e accesso con email e password |
| [hq.digireale.com/hq?app=1](https://hq.digireale.com/hq?app=1) | Avvio diretto del diario HQ |
| [hq.digireale.com/hq](https://hq.digireale.com/hq) | Pannello di amministrazione |
| [hq.digireale.com/hq?aggiorna=1](https://hq.digireale.com/hq?aggiorna=1) | Verifica aggiornamenti del browser e avvio del diario |
| [hq.digireale.com/hq?registrati=1](https://hq.digireale.com/hq?registrati=1) | Registrazione dell’account |
| [hq.digireale.com/hq?recupera=1](https://hq.digireale.com/hq?recupera=1) | Recupero della password con chiave di recupero |

Il numero di versione e il nome in codice sono visibili nell’app. Se un’installazione già aperta mostra un nome precedente, salvare le modifiche, aprire il collegamento di aggiornamento in una scheda e scegliere **Verifica aggiornamento e apri**. Il collegamento diretto resta disponibile se la verifica non riesce. Non cancellare i dati del sito per risolvere il problema, perché possono contenere quaderni locali. Un’icona installata in passato può conservare il vecchio indirizzo fino all’aggiornamento del browser.

## Funzioni del diario

- Albero di cartelle, note e sottonote, con selezione del quaderno e memoria dell’ultimo nodo aperto. Il nome del quaderno e la versione restano visibili nell’intestazione.
- Accesso prioritario ai quaderni online. Il quaderno locale si crea o si seleziona esplicitamente. Alla prima configurazione si può inizializzare il primo quaderno online.
- Comandi compatti per albero, esportazione e importazione. L’indicatore del quaderno condiviso cambia quando è presente una condivisione.
- Interfaccia adattata a schermi piccoli, con gestione delle aree sicure e della tastiera. Il nome del quaderno è mostrato in alto e l’albero permette di creare note e cartelle.
- Data e ora facoltative sulla stessa riga quando si va a capo. Il comando **APPO** inserisce Aspirazione, Problema, Progetto e Opportunità.
- La chiusura del diario termina anche la sessione online se non ci sono salvataggi in corso e non risultano modifiche negli ultimi dieci minuti.
- Il catalogo in `apps/web/src/common/appo-codenames.ts` contiene 1.000 nomi motivazionali distinti. Lo script di versione associa un nome a ciascun numero.

## Account e amministrazione

L’email è il nome dell’account. La registrazione può richiedere un codice di verifica inviato via email. Un nuovo account resta in attesa dell’approvazione dell’amministratore. Il pannello permette di invitare utenti, gestire gli inviti, abilitare o sospendere account e richiedere l’invio delle istruzioni per recuperare la password. La sospensione invalida l’accesso online.

Nel pannello autonomo /hq il comando **Aggiungi utente** apre il modulo di invito. L’elenco consente di cercare e filtrare gli account, approvarli, sospenderli, riattivarli e inviare le istruzioni di recupero quando disponibili. La versione è visibile nell’intestazione del pannello. Dalle impostazioni del diario, **Apri pannello gestione utenti** apre la stessa pagina.

Il servizio email usa Resend. Il recupero invia un collegamento alla pagina dedicata e richiede la chiave di recupero creata sul dispositivo. L’email da sola non decifra i quaderni. Anche per l’amministratore valgono le procedure di recupero disponibili nel pannello. Better Auth gestisce l’autenticazione e le sessioni con il supporto delle chiavi derivate sul dispositivo. Il pannello ha una sessione separata.

## Cifratura e condivisione

La password viene usata sul dispositivo per derivare chiavi distinte. Il server riceve materiale di autenticazione derivato e conserva verificatori e chiavi cifrate. I contenuti sincronizzati e i nomi dei quaderni sono cifrati prima dell’invio. Il server vede alcuni metadati, fra cui email, dimensioni, tempi di aggiornamento e relazioni di condivisione. La protezione dipende anche dalla sicurezza del dispositivo e del codice servito dal sito.

Per condividere un quaderno online, premere **Condividi** nella barra del quaderno aperto. Il comando è disponibile anche in **Quaderni**. Cercare l’email di ciascun account registrato e abilitato, confrontare il codice di sicurezza e scegliere solo lettura oppure lettura e scrittura. Il destinatario accetta l’invito dalla lista dei quaderni condivisi. Il proprietario può cambiare il ruolo o interrompere la condivisione. Il quaderno ricevuto in sola lettura mostra il relativo stato e nasconde i comandi di modifica nell’albero e nel gestore file. Gli account in attesa o sospesi non possono ricevere nuovi inviti. La sospensione del proprietario impedisce l’accesso online al quaderno condiviso.

I quaderni online possono essere condivisi con account autorizzati in lettura o in lettura e scrittura. La chiave del quaderno viene protetta per ciascun destinatario. La revoca richiede la rotazione della chiave per le modifiche successive. Le copie già ricevute dal destinatario rimangono sul suo dispositivo. La sincronizzazione e la risoluzione dei conflitti avvengono con logica client e controlli di autorizzazione sul server.

Prima della rotazione il client scarica le modifiche disponibili e il server controlla il punto di sincronizzazione. La ricifratura e il successivo caricamento richiedono una connessione stabile. Conservare un backup del quaderno prima della rotazione, che non è un’operazione atomica.

## Backup dei quaderni

Dal diario si può esportare il quaderno corrente o un ramo e importare un backup. L’importazione dal comando generale crea un nuovo quaderno. Dal gestore dell’albero si può importare in una nuova cartella del quaderno corrente. Controllare la destinazione prima di importare.

Il file `.appo` contiene un involucro JSON cifrato che protegge un documento OPML 2.0. Il documento non cifrato può essere esportato in formato `.opml`. L’involucro versione 2 usa AES-256-GCM e una chiave derivata con PBKDF2-SHA256, 600.000 iterazioni, salt casuale da 16 byte e IV da 12 byte. Conservare separatamente la password del file. Il documento include la struttura e il testo compatibile. Allegati, cronologia, cestino e credenziali sono esclusi. Sono supportati anche i backup Appotree compatibili già gestiti dall’importatore.

## Backup del server

Un Worker pianificato separato controlla ogni ora se è trascorso l’intervallo configurato. La configurazione iniziale prevede una copia ogni 5 ore e la conservazione di 7 copie. Dal pannello si possono modificare intervallo e numero di copie, creare un backup manuale, vedere l’ultimo controllo del pianificatore e selezionare una copia da scaricare. I nomi usano giorno, mese, anno, ora e minuto nel fuso Europe/Rome.

Le copie risiedono nel database D1 HQ e includono record cifrati di account, quaderni, elementi sincronizzati e condivisioni. Escludono verificatori delle password, sessioni e allegati R2. La cancellazione di account o quaderni può rimuovere i rispettivi record anche dalle copie. Durante il download il browser cifra l’archivio `.appobackup` con una password scelta dall’amministratore. Le copie in D1 condividono quote e rischi del database di produzione. Conservare anche copie scaricate in un luogo separato.

Le istruzioni per estrarre l’archivio sono in [servers/sync/BACKUPS.md](./servers/sync/BACKUPS.md). L’estrazione produce record cifrati in NDJSON e non modifica il database. Il ripristino in produzione richiede una procedura controllata separata.

## Struttura del fork

| Percorso | Contenuto |
| --- | --- |
| `apps/web` | Interfaccia web, diario, editor, albero e avvio PWA |
| `apps/web/hq` | Pannello amministrativo e pagine autonome di registrazione, recupero e aggiornamento |
| `apps/web/src/common` | Versione, nomi in codice, modello dell’albero e importazione OPML |
| `apps/web/src/utils` | Controllo aggiornamenti, viewport mobile e utilità |
| `packages/editor`, `packages/core`, `packages/crypto` | Componenti condivisi derivati dal progetto originale |
| `servers/sync` | API, autenticazione, schema D1, condivisioni, backup e Worker pianificato |
| `scripts/build-hq.mjs` | Generazione della distribuzione Cloudflare Pages |
| `scripts/next-appo-version.mjs` | Incremento della versione e selezione del nome in codice |

La distribuzione HQ usa Cloudflare Pages per il frontend e il Worker di instradamento, D1 per i record sincronizzati e un Worker con cron per i backup. Le API sono sullo stesso dominio del diario. R2 è opzionale e richiede una configurazione separata per gli allegati. Resend è usato per le email. Le credenziali e gli identificativi di produzione vanno configurati come segreti o binding nell’ambiente, fuori dal repository.

## Preparare una distribuzione

Servono Node.js 22, npm e le dipendenze del monorepo. Dalla radice del repository

```bash
npm ci --ignore-scripts
node scripts/bootstrap.mjs --scope=web
npm ci --prefix servers/sync --ignore-scripts
npm run build:hq -- build/hq-1.25
```

La cartella di destinazione deve essere vuota. Per una nuova versione eseguire `npm run version:appo:next` e usare una nuova cartella. La build genera `_worker.js`, `_routes.json`, `_headers`, la pagina di avvio e `app-release.json`. Distribuire il contenuto della cartella sul progetto Pages HQ. Il progetto deve avere il binding D1 `DB` e i segreti email configurati. Il Worker di backup deve puntare allo stesso D1, con cron orario e accesso pubblico disabilitato. Il modello di configurazione è in `servers/sync/backup-worker.wrangler.toml.example`.

Dopo la distribuzione verificare il numero nell’app, l’accesso con email e password, il pannello, il recupero email, l’elenco dei backup e l’apertura da telefono. Per dettagli operativi aggiuntivi consultare [CLOUDFLARE-HQ.md](./CLOUDFLARE-HQ.md) e [servers/sync/BACKUPS.md](./servers/sync/BACKUPS.md).

## Evoluzione della linea HQ

| Versione | Sviluppo principale |
| --- | --- |
| 1.13 Fiducia | Quaderni online, backup cifrati e amministrazione utenti |
| 1.14 Speranza | Albero mobile e chiusura della sessione online dopo inattività nelle condizioni previste |
| 1.15 Passione | Accesso online e creazione dei nodi da mobile |
| 1.16 Volontà | Better Auth e recupero tramite email |
| 1.17 Energia e 1.18 Forza | Avvio HQ e allineamento della versione dopo il login |
| 1.19 Determinazione | Comando APPO e controllo delle date |
| 1.20 Costanza | Rilevamento della nuova release e aggiornamento dell’avvio |
| 1.21 Pazienza | Data e ora sulla riga appena scritta |
| 1.22 Gratitudine | Intestazione mobile e viewport stabilizzati |
| 1.23 Gioia | Ingresso di recupero e aggiornamento del percorso di avvio installato |
| 1.25 Entusiasmo | Condivisione dei quaderni e protezione degli accessi in sola lettura |
| 1.26 Ottimismo | Intestazione mobile stabile durante l’apertura delle note e ripristino della selezione senza focus automatico |

## Collaudo mobile

Avviare una copia locale dell’app su `127.0.0.1:4179`, installare WebKit per Playwright ed eseguire `node scripts/test-mobile-header.mjs`. Per un altro indirizzo locale impostare `APPO_TEST_URL`. Il test crea un quaderno temporaneo nel browser isolato e controlla intestazione e versione all’apertura, alla riapertura e in orizzontale. Il collaudo emula WebKit e richiede una verifica su iPhone reale per tastiera e barre del browser.

## Lavori ancora da completare

- Verificare su dispositivi reali iPhone con Firefox e Pixel, con tastiera, rotazione, barre del browser e riapertura dell’app installata.
- Preparare e collaudare un ripristino amministrativo completo da `.appobackup` in un ambiente isolato. L’estrattore attuale non importa automaticamente in D1.
- Definire la gestione e il backup degli allegati quando si abilita R2. I backup D1 non li comprendono.
- Verificare periodicamente il cron, la conservazione e il download delle copie fuori da D1. Valutare quote e costi con dati reali.
- Estendere i test di regressione su aggiornamenti PWA, accesso, collaborazione concorrente e importazioni interrotte.

## Origine e licenza

Il codice deriva da [Notesnook](https://github.com/streetwriters/notesnook) di Streetwriters (Private) Limited ed è distribuito con licenza [GNU GPL v3 o successiva](./LICENSE). Conservare gli avvisi di copyright e rendere disponibile il codice sorgente corrispondente secondo la licenza. Appojournal è un fork indipendente e non è affiliato a Streetwriters. Notesnook è un marchio del suo titolare.
