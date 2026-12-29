# BLACK SHEEP — Roadmap operativa

> **Fonte unica di verità.** Se una cosa non è qui, non esiste. Se è fatta, si spunta qui.
> Aggiornato per l'ultima volta: 2026-12-28 (diagnosi delle email mancanti sui dati di produzione; corretti nel codice, da mettere online: pass a chi entra dal bottone della newsletter, richieste di lista perse di chi non ha ancora confermato, newsletter scambiata per lista; cron confermati; prima, 2026-10-06: fix urgenti dalla diagnosi del 05/10: doppio scan, form, cron, header, email; Parcheggio: format Instagram scartati dal lavoro sugli spot in `spots/`. Aggiornato il 2026-12-29: PR #20 online e provata con Gmail. Tutto su `master`. Newsletter e sito ripubblicati. Area admin chiusa a chi non ha fatto il login. Online il link per la porta; manca la prova con un telefono vero).
>
> **Per Claude (ogni sessione):** leggi questo file prima di proporre lavoro. Quando chiudi un
> task, spunta la casella nello stesso commit del codice e aggiorna la data qui sopra.
> Non aggiungere fasi nuove senza discuterle con Lorenzo: le idee vanno in "Parcheggio".

## Direzione (decisa il 2026-08-30)

Black Sheep è **il case study**. Il prodotto vendibile è lo stack: CRM eventi + liste +
presenze + canali (email/push/WhatsApp) per organizzatori di serate, locali e collettivi.
Il cuneo contro Xceed/Dice/Fever: **loro tengono i dati dei clienti, noi li diamo all'organizzatore.**

Pricing di riferimento: setup fee 800–1.500 € + canone 49–99 €/mese (o fee per evento).
Il canone puro 150–300 € non è validato — l'unico dato reale osservato è 1.000 € una tantum.
Tappa 1 realistica: 30–50 clienti = 50–120k €/anno. Non un milione.

---

## Fase 0 — Dati che sbloccano tutto (1–2 gg)

- [x] Migration: `subscribers.phone text`, `subscribers.instagram_handle text` (entrambi nullable per i legacy)
- [x] API `/api/subscribe`: accetta e normalizza telefono + Instagram (opzionali)
- [x] API `/api/events/register-and-subscribe`: telefono OBBLIGATORIO, backfill di ciò che manca
- [x] API `/api/events/register`: gate `phone_required` per l'iscritto che non ha un numero
- [x] Form iscrizione (UI): campo telefono + campo Instagram, entrambi opzionali
- [x] Form registrazione evento (UI): campo telefono nel dialog non-iscritto + nuovo `PhoneRequiredDialog` per lo stato `phone_required` (hook `useEventRegistration`)
- [x] Flusso click-da-email (`/api/events/register-from-email`): stesso gate telefono del form, con pagina di completamento (oggi gestisce solo `gender_required`)
- [x] Zod: `subscribeSchema` e `registerAndSubscribeSchema` aggiornati (la validazione telefono esiste già in `contactHelpSchema`)
- [x] Export CSV/XLSX: nuove colonne telefono + IG
- [x] Admin: tab "Scaduti" per non far sparire in silenzio i pending scaduti
- [x] Sunset policy: nuovo `status='expired'`, cron che marca i pending non confermati dopo 14 giorni (NON cancellare: audit GDPR + re-opt-in)
- [x] Mittente delle email: verificato il 2026-09-19, in produzione parte gia' da blacksheep-community.com. Nessun record DNS da aggiungere — **Fase 0 chiusa**
- [x] Privacy policy aggiornata (telefono + IG + finalità WhatsApp futura)

**Done quando:** un'iscrizione nuova salva telefono e IG, i pending scaduti spariscono dagli invii, e una mail di prova passa DMARC da `mail.`.

**Stato 2026-08-31:** back-end e UI completi e verdi (767 test, tsc pulito, build ok). I numeri sono normalizzati E.164 e gli handle IG ridotti a lowercase in `src/lib/contact-fields.ts`; il DB rifiuta con CHECK qualunque altro formato. Il telefono e' chiesto una volta sola su tutti e tre i percorsi (form evento, dialog non-iscritto, click-da-email). Sunset policy e privacy fatte. Resta solo il sottodominio `mail.`, che e' configurazione DNS/Resend, non codice — vedi docs/DEPLOY-PENDING.md.

## Trovati strada facendo

- [x] **`subscribers.subscribed_at` non esiste in produzione** (scoperto il 2026-09-19 eseguendo le
      verifiche del deploy). Il codice la usa da aprile: `/api/cron/send-followups` la nomina nella
      select senza fallback, quindi **i solleciti di conferma non sono mai partiti** — il pannello
      admin sopravvive solo grazie a un fallback a `select *`. Migration
      `20260919000000_subscribers_subscribed_at.sql`, con backfill da `created_at`.
- [x] (Verificato il 2026-12-28 dai dati: 263 solleciti in 37 giorni, tutti nell'ora delle 10 UTC.)
      Dopo il deploy, controllare che il cron dei follow-up giri davvero (Vercel → Logs, oppure i
      199 pending che iniziano a ricevere il sollecito). Se non parte, il problema e' un altro.

- [x] **Le newsletter arrivavano solo a 1000 iscritti.** La query dei destinatari non paginava e
      Supabase tronca le risposte REST a 1000 righe: con 2.182 confermati, 1.182 non venivano
      nemmeno registrati come destinatari della campagna. Stesso difetto su lista alla porta ed
      export. Risolto con `src/lib/fetch-all-rows.ts` (2026-09-19).
- [x] Ricontrollare a mano le campagne gia' inviate: i destinatari mancanti non sono "falliti",
      semplicemente non esistono nello storico. Se una comunicazione importante e' partita solo a
      1000 persone, va rimandata al resto della lista. **Controllate il 2026-10-06** (sei campagne
      ferme a 1000, dal 2026-08-10 al 2026-09-14): Lorenzo ha deciso di non rimandarle.

- [x] **Deploy in produzione eseguito il 2026-09-20.** Schema allineato (17 colonne su
      `subscribers`, tutte presenti), `QR_SIGNING_SECRET` creata, build remota verde.

- [x] **La mascotte usciva sfocata.** Il velo scuro dell'hero ha un `backdrop-filter`, che sfoca
      tutto cio' che sta sotto; mascotte e velo erano entrambi a z-index 2 e, a parita', vinceva
      il velo perche' viene dopo nel DOM. Segnalato da Lorenzo su iPhone. Mascotte a z-[3],
      splash a z-[4], contratto degli strati scritto come commento su entrambi i lati perche' non
      venga rifatto. Verificato in produzione: mascotte 3 sopra velo 2.

- [x] **I `.env` locali finivano sulla macchina di build.** Le regole in `.vercelignore` avevano lo
      slash iniziale, quindi valevano solo per la radice: `apps/newsletter/.env.local` (service role
      key, chiave Resend, NEXTAUTH_SECRET, hash password admin, VAPID privata) veniva caricato a
      ogni deploy, e `next build` lo legge sempre. Pattern resi validi a ogni livello.

- [x] **Nome sulla schermata di conferma iscrizione** (richiesta di Lorenzo, 2026-09-20). Chi
      screenshotta quella schermata e la mostra all'ingresso adesso mostra anche un nome: uno
      screenshot girato in un gruppo non vale piu' per tutti. Il QR resta la difesa vera.
- [ ] **Stesso nome sulla pagina di conferma da link email** (`/events/[slug]/registered`): e' la
      seconda superficie con lo stesso problema e oggi non mostra il nome. Serve decidere come
      passarglielo: il redirect `status=ok` non porta il token, e metterlo nell'URL espone il
      token di disiscrizione. Alternativa: il nome nell'URL, ma e' modificabile a mano.
- [x] **Scheda della persona allo scan** (richiesta di Lorenzo, 2026-09-20): nome, email, quante
      volte e' stata in lista e quante e' entrata davvero. Sta sotto la fotocamera invece che
      sopra, cosi' non serve un tap per ogni persona in coda; si chiude con la X. I dati
      viaggiano dentro la lista scaricata, quindi funziona anche senza rete.
      **Contropartita accettata**: la lista scaricata ora contiene le email dei registrati della
      serata e resta nel telefono. Prima non ci andavano apposta.
- [x] **Pass scaricabile anche dalla schermata di conferma** (richiesta di Lorenzo, 2026-09-20),
      non solo dall'email: molti chiudono la pagina prima che l'email arrivi.
      Il link della schermata NON usa il token dell'iscritto (che e' anche quello di
      disiscrizione e sarebbe leggibile da chiunque conosca un indirizzo email): usa il token
      firmato del pass, lo stesso valore gia' stampato nel QR, che sblocca solo quel pass.
      `/api/events/pass` accetta ora entrambe le chiavi, perche' i link gia' spediti devono
      continuare a funzionare.
      **Rischio residuo dichiarato**: chi conosce un indirizzo email puo' far partire una
      registrazione e ottenere quel pass. Il controllo che regge e' la scheda alla porta, che
      mostra nome ed email di chi possiede il pass.
- [ ] Stesso bottone sulla schermata "GIA' IN LISTA": chi si era registrato prima e ha perso
      l'email oggi non ha modo di riscaricare il pass senza rifare il giro.
- [x] **Email nere anche su Gmail iOS** (richiesta di Lorenzo, 2026-09-20). Il template era gia'
      nero: e' Gmail che inverte i colori nel suo tema scuro e la consegnava bianca. Passati a un
      nero sporco (#121212 pagina, #1a1a1a scheda), che sta fuori dall'intervallo che Gmail
      inverte. **Da confermare sul campo**: non e' verificabile senza un iPhone con Gmail.
- [x] **Node 20 → 24, fatto il 2026-09-20** prima della scadenza Vercel del 2026-10-01, quando i
      build su Node 20 verranno rifiutati. Dichiarato con `engines.node` nei due package.json
      invece che dal pannello, cosi' resta nel repo. Log del deploy: "Skipping build cache since
      Node.js version changed from 20.x to 24.x", e l'errore di deprecazione e' sparito.
      Verificato dopo il cambio di runtime: landing, privacy, admin/login, /api/health,
      /api/events e /api/config rispondono tutti 200 con dati veri.

- [x] **Doppio scan: "ENTRA" diventava "GIÀ ENTRATO" in una frazione di secondo** (segnalato da
      Lorenzo, 2026-10-05). Causa: il loop della camera leggeva lo stesso QR a ogni frame; il primo
      "ok" cambiava `handleScan`, l'effetto camera ripartiva e la prima lettura dopo il riavvio
      dava "già entrato" sopra il verde. Non c'entrava il database ne' alcun piano a pagamento.
      Fix in `scan-gate.ts` + `DoorScanner.tsx`: un QR tenuto in vista e' un solo scan, la camera
      non riparte piu' a ogni ingresso, un ok recente non viene declassato; il campo manuale
      resta immediato. **Provato solo in test con camera finta: serve la prova sul campo con due
      telefoni** (QR fermo, QR che esce e rientra, due persone di fila).

- [x] **Form evento: vicolo cieco per chi non ha ne' genere ne' telefono** (247 su 2.668 confermati
      al 2026-10-05, query di Lorenzo). Dopo la scelta del genere il server chiedeva il telefono e
      il client rispondeva "Risposta non riconosciuta.": si doveva ricominciare da capo. Ora passa
      al dialog del telefono. Nato con il telefono obbligatorio del 2026-09-20.
- [ ] Il form evento riappare vuoto dopo ogni errore (`EventRegistrationFlow.tsx`: lo stato
      `submitting`/`error` smonta il dialog e si riscrivono i dati). Tocca la UI: da decidere con
      Lorenzo.

- [x] **Newsletter programmate: raggiungevano al massimo 1000 iscritti** (`cron/send-scheduled`,
      con 2.668 confermati). Lo stesso difetto era gia' stato risolto per invio manuale, lista alla
      porta ed export, ma non qui. Ora legge tutti i confermati con `fetchAllRows`.
- [ ] Cron newsletter programmate: il claim `sent = true` avviene PRIMA di leggere gli iscritti. Se
      una lettura fallisce la newsletter resta "inviata" e non riparte. Trigger per intervenire:
      una newsletter programmata segnata `sent` senza campagna.

- [x] **Header `Permissions-Policy: camera=()`** vietava la fotocamera anche alla stessa origine:
      Chrome, Edge e Samsung Browser su Android lo applicano e lo scanner avrebbe mostrato
      "Fotocamera non disponibile" (Safari iOS lo ignora, per questo sull'iPhone non si vedeva).
      Ora `camera=(self)`; microfono e il resto restano vietati.
- [ ] **Verificare l'header sulla pagina scan in produzione** (DevTools, Network, il documento
      `/newsletter/admin/events/<id>/scan`, riga `Permissions-Policy`) e provare lo scanner da
      Chrome su Android. Il sito pubblico (`apps/website`) emette a sua volta `camera=()` e riscrive
      `/newsletter` verso questa app: se qualcuno apre lo scanner passando da li', l'header che
      arriva e' quello del sito.
- [x] `https://newsletter.blacksheep-community.com/` (senza `/newsletter`) rispondeva 404: ora porta
      a `/newsletter` (redirect temporaneo). Il link alla privacy nel dialog di iscrizione a una
      serata puntava a `/privacy` senza basePath e finiva in un 404: ora usa il basePath.

- [x] **Email dopo la registrazione: un errore di Resend veniva solo loggato** e la persona vedeva
      "registrato" senza ricevere nulla, senza retry e senza traccia. Ora retry in linea (2
      tentativi, solo su 429, 5xx o errore di rete, con chiave di idempotenza contro i doppioni) e
      l'email "Sei in lista" dopo la conferma include il pass. **Non e' provato che Resend fallisca
      in produzione**: controllare in resend.com/emails le persone che hanno segnalato il problema
      (nessuna riga = non partita; "Delivered" = spam o promozioni) e il piano in /settings/usage.
- [x] **Il bottone della newsletter ora manda il pass** (2026-12-28, dopo le richieste di
      assistenza della serata del 28/12). `register-from-email` registrava senza inviare nessuna
      email, e la pagina prometteva un promemoria che nessun codice invia. Ora parte l'email col
      pass e il pass si scarica subito dalla pagina (nell'URL c'e' il token firmato del pass, non
      quello di disiscrizione). Invio in un solo punto: `src/lib/event-pass-email.ts`.
      Online dal 2026-12-29. Diagnosi sulle richieste reali: `docs/deploy/diagnosi-email-mancanti.sql`.
- [x] **"Gia' registrato" rimanda il pass** all'indirizzo registrato (2026-12-28), al massimo una
      volta ogni 10 minuti; il pass non torna mai nella risposta del form.
- [x] **Chi era `pending` e ricompilava il form non riceveva niente** (2026-12-28): la riga viene
      scritta prima dell'invio, quindi un invio fallito bloccava la persona per sempre con "controlla
      la tua email". Ora `/api/subscribe` rimanda la conferma (massimo una ogni 10 minuti), e tutte
      le email di conferma ritentano su 429 e 5xx (`src/lib/confirmation-mailer.ts`).
- [x] **La richiesta di lista di chi non ha ancora confermato andava persa** (2026-12-28, trovata con
      i dati della serata). `/api/events/register` rispondeva "conferma prima" senza scrivere nulla in
      `pending_event_intents`, quindi dopo la conferma la persona restava fuori lista. Ora la
      richiesta viene salvata prima di tutto il resto e `/api/confirm` la completa. Online dal 2026-12-29.
- [x] **Chi si iscriveva solo alla newsletter credeva di essere in lista** (2026-12-28): l'email di
      conferma diceva "Manca solo un click per entrare nella lista" a tutti. Ora nomina la serata solo
      se c'e' una richiesta in attesa; altrimenti dice che la lista e' un passo a parte, e la pagina
      dopo la conferma offre la serata aperta con un click (`src/lib/events/fetchJoinableEvents.ts`,
      esclude liste chiuse o piene). Online dal 2026-12-29.
- [ ] **Conferma consegnata ma mai cliccata**: e' il gruppo piu' numeroso (42 iscritti su 147 ancora in attesa,
      4 delle 9 richieste di assistenza del 23-28/12). Resend le segna "delivered", quindi non e' un
      problema di invio. Prima di toccare il codice: iscriversi con un Gmail e un iCloud nuovi e
      guardare in che cartella arriva l'email.
- [x] Tolta la promessa del promemoria da pagina, dialog ed email: nessun codice lo invia.
- [ ] `register-from-email` non controlla capienza ne' chiusura iscrizioni, a differenza del form.
      Trovato il 2026-12-28, non toccato.
- [ ] Rate limiter in memoria (3/min su `register-and-subscribe`, 5/min su `register`, per IP e per
      istanza): cambiare le soglie solo se i log Vercel mostrano 429 reali (su Hobby i log durano
      1 ora: guardarli subito dopo un picco).

- [x] **Deploy dei fix del 2026-10-05 in produzione il 2026-10-06** (SHA `0d65359`, deploy
      `dpl_5YxTzNPsUgvS6xXhG3k9ho9PsZhJ`; nessuna migrazione, nessuna variabile nuova). Verificato
      dal vivo: `camera=(self)` su privacy, API e admin/login; `/` risponde 307 verso
      `/newsletter`; landing, health, events e config rispondono 200. **Non verificato** (serve un
      telefono o un account): scanner da Android e da iPhone, iscrizione di un vecchio profilo senza
      genere e telefono, arrivo dell'email col pass dopo la conferma. Per tornare indietro:
      `vercel rollback https://blacksheep-imohzzsd3-lorenzos-projects-0026e847.vercel.app`
      (il deploy del 2026-09-20). Nello stesso giorno sono seguiti altri deploy (regione, cron,
      re-iscrizione): in produzione ora c'e' `dpl_EHLR46aDyo32q2n5Xcj66qhuEGoH` (SHA `966c9e4`,
      con `--regions dub1`), verificato dal vivo il 2026-10-06 09:24 UTC.
- [x] **Le funzioni Vercel giravano a Washington (`iad1`) con il DB in Irlanda**: ogni query
      attraversava l'Atlantico (+0,1-0,5 s l'una, e un'iscrizione ne fa 4-7). Regione del DB
      confermata da Lorenzo il 2026-10-06 (Supabase: West EU, Irlanda, `eu-west-1`); `dub1` e'
      lo stesso datacenter ed e' valido secondo la doc Vercel. **`"regions": ["dub1"]` in
      `vercel.json` da solo NON e' stato rispettato** (stesso file, deploy senza flag: funzioni a
      `iad1`); con `vercel deploy --prod --regions dub1` le funzioni girano a `dub1` (verificato con
      `vercel inspect` e `x-vercel-id`). Misurato: `/api/config` da 0,5-1,0 s a 0,33-0,47 s,
      `/api/events` da 0,50-0,81 s a 0,35-0,57 s. Il flag e' ora in `scripts/deploy-prod.ps1`.
- [ ] Fissare la regione anche nel dashboard (Vercel, Settings, Functions, Function Region:
      Dublin), cosi' vale per qualunque deploy e non dipende dal flag. Non so perche' il file
      `vercel.json` non venga letto per questo campo mentre rewrite e cron si.
- [x] **Cron `send-scheduled`: sospeso e poi riattivato il 2026-10-06.** Sospeso con il commit
      `7cf8c44` (deploy `dpl_7aV9kksBmhax9adNnoiPWBNwiR77`, 08:27 UTC), riattivato dopo che
      Lorenzo ha neutralizzato la riga di giugno (verificato in lettura alle 08:41 UTC:
      `sent = true`, 0 newsletter in coda, 0 campagne create oggi). Letto in produzione: in `scheduled_newsletters` c'e'
      1 riga non inviata, "BLACK SHEEP" programmata per il 2026-06-22 08:00 UTC
      (`id dbecb1d0-2913-4eb0-851f-38638863a388`, `sent = false`); il primo giro del cron l'avrebbe
      mandata a tutti i 2.671 confermati. Non e' partita (0 campagne create oggi) e in tutto lo
      storico non esiste nessuna campagna con `source = 'scheduled'`: **il cron delle newsletter
      programmate non ha mai funzionato** e la newsletter di giugno e' rimasta in coda per tre mesi
      e mezzo. Risolto con `update scheduled_newsletters set sent = true where id = 'dbecb1d0-...';`
      (la riga resta, marcata come gestita) e con il cron rimesso in `crons` di
      `apps/newsletter/vercel.json`. Da valutare in Parcheggio: oggi nessun limite di ritardo, una
      programmazione dimenticata parte quando il cron torna a funzionare, anche mesi dopo.
- [ ] **Verificare la prima esecuzione di `send-scheduled`** (08:00 UTC, puo' partire fino alle
      08:59; la prima volta puo' essere domani): Vercel, Settings, Cron Jobs, "View Logs" del job,
      200 atteso con `scheduled: []`. Con la coda vuota non invia nulla.
- [ ] **Prime esecuzioni dei cron attivi, mai provate** (letto in produzione il 2026-10-06):
      `send-followups` (10:00 UTC, puo' partire fino alle 10:59) scrivera' a 115 pending con meno di 3
      solleciti, 50 dei quali pending da oltre 14 giorni; altri 238 pending hanno gia' 3 solleciti.
      La quota Resend non e' un problema: la campagna del 2026-10-05 ha consegnato 2.670 email in
      un giorno, impossibile sul piano Free. `expire-pending` (04:00 UTC) segnera' scaduti i 288
      pending oltre i 14 giorni, se la migrazione `20260831` e' applicata ("scaduti" oggi e' 0, il
      che non lo prova). Il difetto che li riscadeva dopo la re-iscrizione e' corretto (vedi sotto).
- [x] **Chi si re-iscrive non viene piu' riscaduto prima di confermare** (2026-10-06;
      `opt-in.ts`, `subscribe/route.ts`, `register-and-subscribe/route.ts`,
      `resend-confirmation/route.ts`). Gli upsert che rimettono a `pending` e mandano una nuova
      conferma ora riavviano `subscribed_at` (i 14 giorni) e, per persone nuove, `unsubscribed` o
      `expired`, azzerano anche i solleciti. Per chi e' gia' `pending` (nuova registrazione a un
      evento, "Reinvia") riparte solo `subscribed_at`: i solleciti restano al loro conto, cosi'
      nessuno puo' tenere vivo un indirizzo altrui rimandando il form. Prima il cron lo riscadeva
      la notte dopo e il link di conferma rispondeva "invalid".
- [x] **`expire-pending` indurito prima della sua prima esecuzione** (domani 04:00 UTC, 288
      righe): update a blocchi da 100 id (l'elenco viaggia nell'URL: con 200 restavano circa 500
      caratteri di margine sugli 8 KB di un gateway e un errore avrebbe dato 500 ogni notte),
      guardia `status = 'pending'` su ogni blocco (chi conferma a meta' giro non viene scaduto) e
      conteggio delle sole righe davvero cambiate.
- [ ] Minori emersi dalla revisione, da valutare: `/api/subscribe` ignora l'errore della ricerca
      iniziale (`.single()`): un errore transitorio su una riga `blocked` o `confirmed` la farebbe
      arrivare all'upsert e la rimetterebbe a `pending`; l'invio manuale dei solleciti dall'admin e il
      conteggio "pronti" usano `created_at` invece di `subscribed_at`, quindi una persona
      re-iscritta risulta subito pronta; `expire-pending` non protegge una riga il cui
      `subscribed_at` viene rinnovato nei pochi secondi fra la select e l'update.
- [x] **Deploy `dpl_7aV9...` verificato dal vivo il 2026-10-06 08:36 UTC**: funzioni a `[dub1]`, API
      servite da `dub1`, pagine 200, `/` 307, `/api/cron/send-followups` senza credenziali 401,
      nessun errore 5xx nei log dell'ultima mezz'ora.
- [x] Le campagne manuali del 2026-08-10, 08-17, 08-24, 08-31, 09-07 e 09-14 hanno
      `recipient_count` 1000: arrivarono ai primi 1000 iscritti (il tetto di Supabase, risolto il
      2026-09-19). La prima completa e' quella del 2026-10-05 (2.670). **Decisione di Lorenzo,
      2026-10-06: non si rimandano, "ormai sono andate".** Chiude anche "Ricontrollare a mano le
      campagne gia' inviate".
- [x] Solleciti di `send-followups` del 2026-10-06 (115 pending): **Lorenzo ha scelto di lasciare il
      cron attivo.**

### Serata del 28/12/2026: chi non ha ricevuto l'email

Verificato il 2026-12-28 alle 23:25 in sola lettura su Supabase, Resend e log Vercel. In produzione
gira ancora `dpl_EHLR46aD`, quindi la PR #20 non e' online. Tutti i numeri sono di quell'ora.

- **Chi e' in lista (220):** 191 dal modulo, con 190 pass consegnati e 1 in ritardo; 29 dal bottone
  della newsletter (13,2%), con nessun invio. La PR #20 corregge questi 29.
- **Chi ha scritto all'assistenza (9 persone in 7 giorni):** nessuno viene dal bottone. 4 non hanno
  mai confermato, 3 sono iscritti ma fuori da questa lista (2 avevano scritto il 23/12, per
  un'altra serata), 2 hanno il pass consegnato ma avevano scritto prima di entrare in lista. Delle
  6 persone cercate su Resend, tutte le email risultano "delivered": accettate dal server di posta, che non vuol dire arrivate in Posta in arrivo.
- **Chi crede di essere in lista e non lo e':** 213 nuovi iscritti da quando la serata e' online,
  93 confermati e in lista, 64 confermati ma fuori lista, 52 mai confermati (di cui 43 senza
  richiesta di lista salvata).
- Escluso: quota Resend (3.930 invii in un giorno, quindi non e' il piano Free), errori di invio
  nell'ultima ora di log (0; il resto della giornata non e' piu' disponibile su Hobby), link di
  conferma invalidati dal reinvio (il token non cambia mai), scadenza o capienza della serata.

Le correzioni sono i punti con data 2026-12-28 piu' sopra, nella stessa parte del file (PR #20,
commit `2275e32` e `d91b441`). Le richieste di lista perse per questa serata sono [Probabile] almeno
17: persone che hanno usato "Reinvia email", che esiste solo in quel percorso.

- [x] **Deploy della PR #20 il 2026-12-29** (`dpl_HCuYerjpKMQfWW2DQ4Ts178B2kSH`, commit `91c8b75`):
      verificato che il codice online e' identico al commit e che le pagine pubbliche rispondono.
- [x] **Prova dal vivo della PR #20** sulla serata del 4 gennaio: newsletter, "Entra in lista" senza
      confermare, conferma. **Gmail riuscita il 2026-12-29**: richiesta salvata prima della conferma,
      in lista nello stesso secondo della conferma, pass "delivered"; email di conferma in Posta in
      arrivo (casella che riceveva gia' le nostre email, quindi la cartella dice poco sui nuovi).
      iCloud non provato: Lorenzo non ha un indirizzo, puo' farlo uno dei soci.
- [x] **Bottone del genere leggibile** (2026-12-29, `SubscribeForm.tsx`): l'opzione scelta e' piena e il
      mouse non la spegne piu'. Visto in locale. Online dal 2026-12-29.
- [x] **Tutto su `master`** (2026-12-29, PR #18, avanzamento diretto). `master` non pubblica piu' da solo:
      `git.deploymentEnabled` nei due `vercel.json`, provato su un ramo usa e getta.
- [x] **`www.blacksheep-community.com/newsletter` funziona** (2026-12-29): sito ripubblicato, prima 404.
      La pagina "Coming Soon" e' voluta (`middleware.ts`) e resta.
- [x] **Correzioni del 29/12 online** (`003ec58`): conferma per gli scaduti e bottone del genere.
- [x] **Controlli GitHub tutti verdi** (2026-12-29): Ubuntu 24.04 per gli E2E, build del sito caricata
      davvero per Lighthouse, Node 24 come in produzione.
- [x] **Chi e' "scaduto" e clicca la vecchia email di conferma ora viene confermato** (2026-12-29,
      `api/confirm`). Prima riceveva un errore. Bloccati e disiscritti restano esclusi. Online dal 2026-12-29.
- [x] **Rami e PR vecchi chiusi** (2026-12-29): 17 PR Dependabot e i rami gia' compresi in `master`.
- [ ] **Resti da decidere con Lorenzo**: `claude/fix-admin-login-cKfID` (uno script per la password admin),
      `backup/feat-blacksheep-list-old`, e le copie `blacksheep-mascot-trilemma` e `blacksheep-prod-tmp`,
      che hanno file non salvati. Gli aggiornamenti di sicurezza di Next stanno in `wt/deps-blacksheep`.
- [x] **`spots/` esclusa dal deploy** (2026-12-29): `/spots` in `.vercelignore`. Pesa circa 800 MB e nel
      deploy del 2026-10-06 era salita.

## Fase 0-bis — Perche' iscriversi (idea di Lorenzo, 2026-08-31)

- [x] Micro-copy sotto il campo telefono: "Serve solo per avvisarti se cambia qualcosa la sera stessa"
- [ ] Blocco "cosa ottieni" sopra il form — **bloccato**: servono i tre fatti dai soci
      (sezione 1 di docs/DOMANDE-PER-IL-TEAM.md). Senza, si scriverebbero promesse non mantenute
- [x] Completamento profilo dopo la conferma: la pagina di conferma chiede telefono e IG, senza obbligo

## Fase 1 — QR check-in end-to-end (4–6 gg)

- [x] Token firmato HMAC per registrazione (segreto in env, mai UUID nudo) — `src/lib/qr-token.ts`
- [x] Generazione QR + pass PDF alla registrazione, linkato nell'email — `src/lib/event-pass.ts`, `/api/events/pass`
- [x] Pagina `/pass/[token]`: rassicura chi inquadra il proprio QR, senza mostrare il nome e senza registrare nulla
- [x] Scanner nell'admin (`/admin/events/[id]/scan`): fotocamera via BarcodeDetector, lista scaricata sul telefono, decisione **offline**, coda su localStorage e invio automatico al ritorno della rete
- [x] Anti-passback: secondo scan dello stesso token → "già entrato", con orario del primo ingresso
- [x] Scrittura su `event_attendance` (tabella già esistente) + fallback spunta manuale già presente
- [ ] Prova sul campo con due telefoni prima della serata: pass su un telefono, scanner sull'altro, modalita' aereo a meta' prova
- [ ] Test E2E Playwright dello scanner (oggi coperto da test unitari e di componente)
- [x] **Accesso alla porta senza credenziali admin** (chiesto il 2026-12-28, costruito e
      online dal 2026-12-29). Nella pagina iscritti della serata il riquadro "Chi sta alla porta" crea un
      link firmato: apre solo lo scanner di quella serata, mostra i nomi e mai le email, scade 12 ore
      dopo l'ora di fine scelta dall'admin (proposta 05:00). Si spegne prima archiviando la serata.
      Nessuna migrazione. Progetto: `docs/superpowers/specs/2026-12-29-link-porta-design.md`.
- [x] **Lo scanner non avvisava quando il server rifiutava gli ingressi** (online dal 2026-12-29).
      Ora lo dice, riprova da solo e, se la sessione admin e' scaduta, porta al login. Uso reale
      finora: 35 ingressi segnati in 7 serate, nessuno alle 23:25 del 28/12.
- [x] **Pagine nere: disiscrizione, 404 e errore** (trovato, corretto e online dal 2026-12-29).
      Il testo finiva sotto lo sfondo del sito: chi si disiscriveva non vedeva la conferma ne' il
      bottone per cancellare i propri dati. Ora `e2e/readable-pages.spec.ts` misura se si legge. Gira su GitHub a ogni push (`npm run test:readable`, senza database).
- [ ] Provare il link per la porta con un telefono vero, prima di una serata: Android e iPhone.

**Done quando:** una serata vera viene fatta col telefono in mano, senza rete, e i numeri tornano.

**Dopo (non bloccante):** pass Apple/Google Wallet — Apple richiede Developer Program 99 $/anno.

## Fase 2 — Segmentazione (3–4 gg)

- [ ] Eseguire il piano già scritto: `docs/plans/2026-04-26-segmentation-and-tagging.md` (tabelle `tags` + `subscriber_tags`, search bar, `audience_filter` sulle campagne)
- [x] `capacity` che blocca davvero le registrazioni su entrambi i percorsi di iscrizione
- [ ] Lista d'attesa quando la capienza e' esaurita (oggi si legge solo "lista piena")
- [ ] Capienza e intent pendenti: chi conferma l'email dopo che la lista si e' riempita entra comunque (il controllo e' al momento della richiesta, non della conferma)
- [ ] Segmenti derivati dalle presenze, non dalle aperture: "sempre presente", "una volta 6 mesi fa", "iscritto mai venuto"

## Fase 3 — Il drop (2 gg)

- [ ] Presale e tavoli visibili alla lista 24–48h prima di Instagram, quantità limitata
- [ ] Countdown e "posti residui" nell'email e nella pagina evento
- [ ] KPI end-to-end: email → click → registrazione (`source='email_link'`) → presenza. **L'open rate esce dai report.**

## Fase 4 — Automazioni AI (2–3 gg)

- [ ] Recap T+12h: entro le 17 del giorno dopo, email con foto della serata + presale della data successiva (pipeline n8n: upload → selezione → copy → invio)
- [ ] Clustering comportamentale sulle presenze → segmenti nominati che alimentano la Fase 2
- [ ] Dedup e identità unica tra email / telefono / IG
- [ ] Media kit generato dai dati (serve anche se la strada A resta chiusa: è materiale di vendita)

## Fase 5 — Galleria foto per evento (4–5 gg)

- [ ] Upload foto per evento (admin), storage su Supabase Storage
- [ ] Galleria accessibile **solo a chi ha fatto check-in**, via token personale
- [ ] Tracciamento di chi apre/scarica → dato di identità
- [ ] Richiesta rimozione foto (GDPR) gestita in un click dall'admin
- [ ] **Fuori scope:** feed pubblico, commenti, chat tra utenti (vedi Parcheggio)

## Fase 6 — Multi-tenancy e billing (15–25 gg) — BLOCCATA

- [ ] **Prerequisito: 10 conversazioni con organizzatori veri sul prezzo.** Finché non sono fatte, non si scrive una riga.
- [ ] `org_id` su tutte le tabelle + RLS reali (oggi è deny-anon e tutto passa dalla service-role key)
- [ ] Auth multi-utente con ruoli (oggi: un solo admin da `ADMIN_EMAIL` in env)
- [ ] Onboarding self-serve, billing, branding per tenant
- [ ] Rate limit condiviso (oggi è una Map in memoria: non regge più istanze serverless)

---

## Progetto separato — Assistente vendite (workspace a parte)

Non è un'app da costruire: è archivio + AI + automazioni.

- [ ] Archivio lead (Airtable o Supabase): azienda, tipo (locale/collettivo/agenzia), frequenza serate, capienza, contatti, stato pipeline, prossima azione
- [ ] Configurare le skill che Lorenzo ha già installate: `daily-leads-brief`, `sales-review`
- [ ] Skill `pricing-nightlife`: prezzo per profilo cliente, non listino generico
- [ ] Skill `outreach-nightlife`: DM e email B2B in italiano, con sequenza di follow-up
- [ ] Skill `weekly-march`: lunedì → 5 lead qualificati, 3 follow-up dovuti, 1 cosa da spedire
- [ ] Template preventivo + generatore PDF
- [ ] Playbook di vendita ricavato dal libro B2B che Lorenzo manderà (uso come riferimento, non ridistribuibile)
- [ ] Pannello progetti: usare Notion/Airtable, **non** costruirlo da zero

**Vincoli da non violare:** automatizzare i DM Instagram viola i ToS Meta (l'account a rischio è quello del brand). WhatsApp Business API richiede BSP, template approvati, opt-in e si paga a conversazione. Cold email B2B a indirizzi aziendali: legittimo interesse + opt-out, va bene.

---

## Decisioni aperte

| #      | Decisione                                                       | Default proposto                                                                                                                                                                                                                            |
| ------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1     | Telefono obbligatorio all'iscrizione?                           | Obbligatorio per le nuove iscrizioni, IG opzionale. Costo: qualche punto di conversione. Alternativa: opzionale ora, obbligatorio solo per registrarsi a un evento                                                                          |
| D2     | Il QR lo scansiona chi?                                         | Admin/staff dalla PWA. Nessuna app nativa in v1                                                                                                                                                                                             |
| D3     | Foto galleria: solo chi ha fatto check-in o tutti gli iscritti? | Solo check-in (è la leva)                                                                                                                                                                                                                   |
| ~~D4~~ | ~~Guscio Capacitor: si porta avanti?~~                          | **DECISO 2026-09-18: archiviato.** Il QR ora si legge nel browser anche su iPhone, quindi il guscio non ha piu' una ragione. Sorgenti nel branch `archive/capacitor-shell`; recupero: `git checkout archive/capacitor-shell -- apps/mobile` |

## Parcheggio (idee valutate e messe da parte, con motivo)

- **Firma di prodotto (interazioni e animazioni da Pixlpin)** — proposta del 2026-11-30 in
  `docs/design/2026-11-30-firma/FIRMA.md`: 44 elementi su tre livelli (base, firma, grafica), quattro
  ondate, 67 riferimenti reali di pixlpin.com. Lorenzo vuole questa firma in tutti i suoi progetti
  (regola del 30/11/2026, skill `pixlpin-firma`). Fuori roadmap per ora: tocca tempi gia' approvati
  (intro mascotte, entrata hero). Da promuovere quando Lorenzo decide, partendo dall'ondata 1 insieme
  ai task aperti del dialog evento e della prova scanner.
- **Sottodominio di invio `mail.blacksheep-community.com`** — messo da parte il 2026-09-19 dopo aver
  guardato il DNS reale. Il dominio principale e' gia' un dominio di invio Resend completo (DKIM
  `resend._domainkey`, return-path `send.` con MX amazonses e SPF, DMARC `p=none; sp=none`): il
  sottodominio non abiliterebbe nulla di nuovo. Serve a isolare la reputazione delle email di massa,
  ma qui non c'e' molto da isolare — la posta in arrivo passa da Cloudflare Email Routing e la posta
  di lavoro sta su un altro dominio. In cambio costa tre record e una reputazione che riparte da
  zero. Da riprendere solo se il volume cresce di un ordine di grandezza o se arrivano problemi di
  recapito misurati (spam rate oltre lo 0,3% in Google Postmaster).

- **Social/feed pubblico con commenti** — muore sotto i 20k iscritti, moderazione quotidiana, rischio GDPR sulle foto. Ripescabile solo dopo la Fase 5.
- **Strada A (vendere audience ai brand)** — richiede media kit e numeri; il media kit si genera comunque in Fase 4.
- **Aggiornare le dipendenze con vulnerabilita' note** — `npm audit` segnala 13 problemi in produzione, 2 critici (next-auth / @auth/core). Nessuno introdotto dal lavoro in corso; l'aggiornamento di next-auth beta va fatto a parte, con i suoi test.
- **Strada B (merch)** — serve una lista 20–30k. Orizzonte 24–36 mesi.
- **QR card A6 da porta e bancone ("ISCRIVITI · inquadra")** — scartata da Lorenzo il 2026-10-06 scegliendo i format per gli spot (`spots/BRIEF-V2.md` §10). Serve l'URL pubblico del sito e una stampa: da riprendere solo se il locale vuole materiale fisico.
- **Loop 16:9 per gli schermi del locale** — non si sa se il locale ha schermi; costa poco una volta fatto il tutorial verticale (`spots/`), ma senza conferma e' lavoro a vuoto. Chiedere ai soci.
- **Story settimanale, carosello "come funziona", copertine highlight Instagram** — scelti da Lorenzo il 2026-10-06 ma messi in coda dopo il tutorial e i due spot separati (`spots/BRIEF-V4-DUE-SPOT.md`). Non sono spariti: partono quando i tre video sono approvati.
