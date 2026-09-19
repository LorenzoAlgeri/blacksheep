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

Aggiornato: 2026-09-18.

---

## 1. Migrazioni database (Supabase prod, SQL editor)

Da eseguire **prima** del deploy del codice: il codice nuovo scrive su colonne che devono già esistere.

- [ ] `apps/newsletter/supabase/migrations/20260830000000_subscriber_contact_fields.sql`
      — aggiunge `subscribers.phone` e `subscribers.instagram_handle` (nullable, con CHECK sul
      formato e indici parziali). Idempotente: rieseguirla non fa danni.
      Rollback documentale: `.rollback_20260830000000_subscriber_contact_fields.sql`
      (attenzione: droppare le colonne cancella i numeri già raccolti).

- [ ] `apps/newsletter/supabase/migrations/20260831000000_subscriber_sunset_status.sql`
      — aggiunge il valore `expired` al CHECK di `subscribers.status` e l'indice per lo sweep
      giornaliero. Da eseguire **prima** del deploy: senza, il cron `/api/cron/expire-pending`
      fallisce a ogni scrittura.
      Rollback: `.rollback_20260831000000_subscriber_sunset_status.sql` (riporta a `pending` le
      righe gia' scadute, altrimenti il CHECK stretto non si ricrea).

**Verifica dopo l'esecuzione:**

```sql
select column_name, is_nullable from information_schema.columns
where table_name = 'subscribers' and column_name in ('phone','instagram_handle');
```

Devono comparire due righe, entrambe `YES`.

## 2. Variabili d'ambiente (Vercel → progetto newsletter)

- [ ] `CRON_SECRET` deve gia' esistere: autentica anche il nuovo cron `/api/cron/expire-pending`.
- [ ] **`QR_SIGNING_SECRET`** (nuova) — firma i pass di ingresso. Generala con
      `openssl rand -base64 32` e impostala su Vercel per Production (e Preview, se vuoi provare
      i pass in preview). **Cambiarla in seguito invalida tutti i pass gia' inviati**, quindi non
      ruotarla tra l'invio dell'email e la serata.
      Se manca: il bottone "Scarica il pass" non compare nelle email e l'endpoint del pass
      risponde 500. Nessun altro flusso si rompe.

## 3. DNS / servizi esterni

Il dominio e' `blacksheep-community.com`, gestito su **Cloudflare**. Il sottodominio di invio e'
`mail.blacksheep-community.com`. Stato del DNS verificato il 2026-09-19 con query dirette:

| Gia' presente | Valore                                                                              |
| ------------- | ----------------------------------------------------------------------------------- |
| SPF radice    | `v=spf1 include:_spf.mx.cloudflare.net ~all` (Cloudflare Email Routing, non Resend) |
| DMARC radice  | `v=DMARC1; p=none; pct=100; rua=…postmarkapp.com; sp=none; aspf=r;`                 |
| DKIM radice   | `resend._domainkey` gia' configurato (dominio principale verificato)                |

Da aggiungere su Cloudflare → DNS → Records, scrivendo il **nome relativo** (Cloudflare aggiunge
il dominio da solo):

- [ ] TXT — nome `resend._domainkey.mail` — valore: la chiave `p=MIGfMA…` che Resend mostra per
      **questo** sottodominio (NON quella del dominio radice, sono diverse).
- [ ] CNAME — nome `rsend.mail` — valore `rsend-eu…mta.net` — **Proxy OFF (nuvola grigia)**.
- [ ] CNAME — nome `send.mail` — valore `send.for…mta.net` — **Proxy OFF (nuvola grigia)**.
- [ ] DMARC: **non aggiungere il record `_dmarc` proposto da Resend.** Ne esiste gia' uno sul
      dominio radice e due TXT `_dmarc` rendono il DMARC invalido. Il sottodominio eredita la
      policy grazie a `sp=none`. Se in futuro vuoi una policy dedicata, il nome corretto e'
      `_dmarc.mail`, mai `_dmarc`.

- [ ] Dopo la verifica di Resend: aggiornare `RESEND_FROM_EMAIL` su Vercel a un indirizzo
      `@mail.blacksheep-community.com`. **Prima controlla da cosa parte oggi la produzione**
      (`vercel env pull`): in locale risulta `info@lorenzoalgeri.it`, e se fosse cosi' anche in
      produzione le newsletter oggi partono da un dominio personale.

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

**Passo 1 — migrazioni.** Incolla `docs/deploy/2026-09-18-migrazioni-prod.sql` nel SQL editor di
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

**Passo 4 — deploy.** `vercel deploy --prod` dalla root del monorepo.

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
