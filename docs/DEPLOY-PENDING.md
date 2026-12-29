# Azioni manuali in sospeso per il prossimo deploy

> **Per Claude:** questo file elenca tutto ciò che NON si applica da solo con un `git push`.
> Ogni volta che scrivi una migration, aggiungi una env var, cambi un DNS o tocchi una
> configurazione esterna, aggiungi qui la riga corrispondente NELLO STESSO COMMIT.
> Quando Lorenzo dice "sto per andare in produzione", leggi questo file e guidalo riga per riga.
> Le righe spuntate restano come storico: si spuntano solo dopo che Lorenzo conferma di averle eseguite.
>
> Contesto: la produzione **non** si deploya da GitHub. Si deploya a mano da locale con la
> Vercel CLI, installata (54.20.0) ma **non autenticata**: il primo comando della sessione di
> deploy e' `vercel login`. Il progetto e' gia' collegato (`.vercel/project.json`).
> Il branch di lavoro è `feat/blacksheep-list`.

Aggiornato: 2026-12-29. **Deploy eseguito il 2026-09-20 e di nuovo il 2026-10-06** (SHA `0d65359`:
fix di scanner, form, cron, header ed email; poi `ba8af7c`: regione `dub1` e rewrite dei cron;
poi `966c9e4`: re-iscrizione e `expire-pending` a blocchi, in produzione come
`dpl_EHLR46aDyo32q2n5Xcj66qhuEGoH`; nessuna migrazione e nessuna variabile nuova), infine il
2026-12-29 la PR #20 come `dpl_HCuYerjpKMQfWW2DQ4Ts178B2kSH`, alle 11:24 UTC `dpl_4cxhAmVXKhVUtSZjy8fM5JdqsdZu` (`003ec58`) e subito dopo `dpl_5Y83A7c5w1Z7djq4yTq6ZfevCJPC` (`73598c7`, area admin chiusa a chi non ha fatto il login), infine alle 15:49 UTC
`dpl_tznNXfKVsNBXK4SnsC9ueQMGbQev` (`bf96cb8`: link per la porta, pagine di disiscrizione, 404 ed errore leggibili; nessuna
migrazione, nessuna variabile nuova), in produzione ora; per annullarla:
`vercel rollback https://blacksheep-nlsagzm7j-lorenzos-projects-0026e847.vercel.app`.

Il link per la porta usa `QR_SIGNING_SECRET`: cambiare quella chiave spegne tutti i link e tutti i pass gia' mandati.

---

## 1. Migrazioni database (Supabase prod, SQL editor)

Da eseguire **prima** del deploy del codice: il codice nuovo scrive su colonne che devono già esistere.

- [x] `apps/newsletter/supabase/migrations/20260919000000_subscribers_subscribed_at.sql`
      — **eseguita il 2026-09-19**, colonna presente in produzione (verificata da Lorenzo).
      — crea `subscribers.subscribed_at`, che il codice usa da aprile ma che in produzione non
      e' mai esistita. Finche' manca, `/api/cron/send-followups` fallisce a ogni esecuzione
      (nomina la colonna nella select, senza fallback): i solleciti di conferma non sono mai
      partiti. Riempie la colonna con `created_at` per le righe esistenti.

- [x] `apps/newsletter/supabase/migrations/20260830000000_subscriber_contact_fields.sql`
      — **eseguita il 2026-09-19**, `phone` e `instagram_handle` presenti in produzione.
      — aggiunge `subscribers.phone` e `subscribers.instagram_handle` (nullable, con CHECK sul
      formato e indici parziali). Idempotente: rieseguirla non fa danni.
      Rollback documentale: `.rollback_20260830000000_subscriber_contact_fields.sql`
      (attenzione: droppare le colonne cancella i numeri già raccolti).

- [x] `apps/newsletter/supabase/migrations/20260831000000_subscriber_sunset_status.sql`
      (applicata: il 2026-12-28 in produzione ci sono 448 iscritti `expired`)
      — **da confermare**: questa non aggiunge una colonna ma allarga un CHECK, quindi l'elenco
      delle colonne di produzione non dimostra che sia passata. Lo verifica la query qui sotto.
      — aggiunge il valore `expired` al CHECK di `subscribers.status` e l'indice per lo sweep
      giornaliero. Da eseguire **prima** del deploy: senza, il cron `/api/cron/expire-pending`
      fallisce a ogni scrittura.
      Rollback: `.rollback_20260831000000_subscriber_sunset_status.sql` (riporta a `pending` le
      righe gia' scadute, altrimenti il CHECK stretto non si ricrea).

**Verifica dopo l'esecuzione — `docs/deploy/verifica-schema.sql`**

Un solo incolla nel SQL editor di produzione. E' generato leggendo tutte le migration del repo
(11 tabelle, 89 colonne) e confronta riga per riga con `information_schema`, piu' il vincolo
`expired` su `subscribers.status`.

**Risultato atteso: nessuna riga.** Ogni riga che esce e' una cosa che il codice cerchera' e che
in produzione non c'e'.

Esiste perche' `subscribed_at` e' mancata per cinque mesi senza che nessuno se ne accorgesse e il
cron dei follow-up falliva in silenzio: meglio scoprire le altre adesso che la sera dell'evento.
Da rigenerare quando si aggiungono migration.

## 2. Variabili d'ambiente (Vercel → progetto newsletter)

- [x] `CRON_SECRET` presente in produzione (verificato il 2026-09-20): autentica anche il nuovo cron `/api/cron/expire-pending`.
- [x] **`QR_SIGNING_SECRET`** — creata in produzione il 2026-09-20, verificata con `vercel env ls`.
      (Istruzioni originali qui sotto, tenute come storico.) Firma i pass di ingresso. Generala con
      `openssl rand -base64 32` e impostala su Vercel per Production (e Preview, se vuoi provare
      i pass in preview). **Cambiarla in seguito invalida tutti i pass gia' inviati**, quindi non
      ruotarla tra l'invio dell'email e la serata.
      Se manca: il bottone "Scarica il pass" non compare nelle email e l'endpoint del pass
      risponde 500. Nessun altro flusso si rompe.

## 3. DNS / mittente delle email

**Nessun record DNS da aggiungere.** Verificato il 2026-09-19 sui record reali: il dominio
`blacksheep-community.com` e' gia' un dominio di invio Resend completo.

| Gia' presente                                      | Cosa fa                                       |
| -------------------------------------------------- | --------------------------------------------- |
| TXT `resend._domainkey`                            | DKIM del dominio principale                   |
| MX + TXT su `send.`                                | return-path Resend (amazonses) con il suo SPF |
| TXT `_dmarc`                                       | `v=DMARC1; p=none; pct=100; rua=...; sp=none` |
| MX `route1/2/3.mx.cloudflare.net`, DKIM `cf2024-1` | posta in arrivo (Cloudflare Email Routing)    |
| A + CNAME `www`, `newsletter`                      | Vercel                                        |

Il sottodominio `mail.` e' stato messo in parcheggio (vedi docs/ROADMAP.md): non abiliterebbe nulla
che non ci sia gia' e farebbe ripartire la reputazione da zero.

Resta invece da verificare **il mittente**:

- [x] `RESEND_FROM_EMAIL` in produzione: **verificato da Lorenzo il 2026-09-19, e' corretto**
      (dominio blacksheep-community.com). L'`info@lorenzoalgeri.it` del .env.local resta solo una
      configurazione di sviluppo locale.
- [x] Nessun record DNS da aggiungere: il dominio e' gia' completo su Resend.
- [ ] Dopo il cambio, mandare una prova a se stessi e controllare negli header che `dkim=pass`,
      `spf=pass`, `dmarc=pass` (in Gmail: Mostra originale).

## 3-bis. Cron

Il nuovo job e' dichiarato in `apps/newsletter/vercel.json` (`/api/cron/expire-pending`, ogni
giorno alle 04:00) e viene registrato da Vercel al primo deploy di produzione. Da controllare
nella dashboard dopo il deploy:

- [ ] Il cron `expire-pending` compare tra i Cron Jobs del progetto ed e' abilitato.
- [ ] Prima esecuzione: il numero di iscritti "In attesa" scende e ricompare sotto "Scaduti"
      nell'admin (oggi sono ~199 pending, molti dei quali storici).

## 4. Ordine di esecuzione del deploy

**Passo 0 — il giorno prima (tempi morti del DNS).** Crea `mail.blacksheep.community` su Resend
e metti i record SPF/DKIM/DMARC nel DNS. La verifica puo' richiedere ore: avviala ora e passa al
resto. `RESEND_FROM_EMAIL` si cambia solo DOPO che Resend segna il dominio verificato.

**Passo 1 — migrazioni.** Incolla `docs/deploy/migrazioni-prod.sql` nel SQL editor di
Supabase **produzione** e premi Run una volta: contiene entrambe le migrazioni in una transazione
e, in fondo, le query di verifica (A: due colonne nullable; B: il vincolo con `expired`; C: quanti
iscritti verranno marcati scaduti alla prima esecuzione del cron). Vanno fatte **prima** del deploy.

**Passi 2-5 — automatizzati.** Da qui in poi usa lo script guidato:

```powershell
.\scripts\deploy-prod.ps1
```

Controlla login, variabili, `NEXT_PUBLIC_SITE_URL`, build/tipi/lint, e deploya solo dopo che hai
scritto DEPLOY a mano. Si ferma da solo se qualcosa non torna. Sotto, gli stessi passi a mano.

**Passo 2 — accesso e variabili.**

```bash
vercel login
vercel env ls production
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))" | vercel env add QR_SIGNING_SECRET production
```

Il secondo comando serve a leggere che valore ha `NEXT_PUBLIC_SITE_URL`: **deve finire con
`/newsletter`**. Se non ce l'ha, i link del pass e delle mail puntano a un indirizzo sbagliato —
correggila prima di deployare. Il terzo genera il segreto e lo scrive su Vercel senza mai
mostrarlo a schermo.

**Passo 3 — controlli locali.** `npm run build && npx tsc --noEmit && npm run lint`: devono
passare tutti e tre.

**Passo 4 — deploy.** `vercel deploy --prod --regions dub1` dalla root del monorepo. Il flag
`--regions dub1` e' necessario: il database e' in Irlanda e, senza, le funzioni girano a Washington
(`iad1`). `"regions"` in `apps/newsletter/vercel.json` da solo non e' bastato (verificato il
2026-10-06). Dopo il deploy: `vercel inspect <url>` deve elencare le funzioni a `[dub1]` e l'header
`x-vercel-id` delle API deve contenere `dub1`. In alternativa il valore si fissa una volta per
tutte nel dashboard (Settings, Functions, Function Region: Dublin).

**Passo 5 — verifiche della sezione 5**, in quell'ordine.

## 5. Verifica post-deploy

- [ ] Iscrizione dalla landing **senza** telefono → arriva l'email di conferma.
- [ ] Iscrizione dalla landing **con** telefono e handle IG → in `subscribers` il numero è
      salvato in formato `+39...` e l'handle è minuscolo senza `@`.
- [ ] Registrazione a un evento da parte di un iscritto storico senza numero → viene chiesto
      il telefono una volta sola; alla seconda registrazione non lo richiede più.
- [ ] Export XLSX di un evento: colonne Telefono e Instagram popolate.
- [ ] **Invio a tutta la lista**: manda una newsletter di prova e controlla che nello storico il
      numero di destinatari sia quello vero (~2.182), non 1.000. Fino a questo deploy le campagne
      si fermavano al tetto di 1.000 righe di Supabase.
- [ ] Pagina privacy: elenca telefono, Instagram, genere e la regola dei 14 giorni.
- [ ] Conferma iscrizione: dopo il click sul link della mail compare il passo facoltativo
      "vuoi lasciarci un numero?" e, salvando, il dato finisce sull'iscritto.
- [ ] Registrazione a un evento di prova: l'email contiene il bottone "Scarica il pass" e il PDF
      si apre con il QR leggibile dal telefono.
- [ ] Scanner: aprire /admin/events/<id>/scan da Chrome su Android, toccare "Aggiorna la lista",
      inquadrare il pass di prova -> "ENTRA"; inquadrarlo di nuovo -> "GIA' ENTRATO".
- [ ] Prova offline: modalita' aereo, due scansioni, poi rete -> il contatore "da sincronizzare"
      torna a zero e le presenze compaiono nella pagina registrazioni.
- [ ] **La prova dello scanner va fatta sul sito deployato, non su localhost**: Safari e Chrome
      danno la fotocamera solo su HTTPS.
- [ ] Inquadrare il pass con la fotocamera normale del telefono: il link deve aprire la pagina
      "IL TUO PASS" e NON un indirizzo con /newsletter/newsletter ripetuto. Se succede, la
      variabile NEXT_PUBLIC_SITE_URL su Vercel contiene gia' /newsletter e va corretta.

## 6. Storico (già eseguito in produzione)

Nessuna voce: la produzione è ferma alla versione precedente a Fase 0.

## Pubblicare il sito `apps/website` (dal 2026-12-29)

`master` non pubblica piu' da solo e `scripts/deploy-prod.ps1` riguarda solo la newsletter. Il sito si
pubblica promuovendo un'anteprima gia' costruita (fatto il 2026-12-29):

```powershell
vercel promote <indirizzo dell'anteprima> --scope lorenzos-projects-0026e847
```

Controllo dopo: `https://www.blacksheep-community.com/newsletter` deve rispondere 200 e la home deve
mostrare ancora "Coming Soon". Per tornare indietro si promuove il deploy `dpl_5u5gp3sXanQTRZPAXJLPthpXR9gf`.
