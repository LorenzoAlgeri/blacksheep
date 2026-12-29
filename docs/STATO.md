# Stato di BLACK SHEEP

Aggiornato al 2026-12-29 per produzione, email, cron, GitHub, sito e accesso alla porta (il resto è fermo al 2026-11-26). Fonti: `docs/ROADMAP.md` (2026-10-06), `docs/DEPLOY-PENDING.md` (2026-10-06), `CLAUDE.md`, `_INDEX.md`, `package.json` (radice, newsletter, website, spots), `apps/newsletter/vercel.json`, `scripts/deploy-prod.ps1`, `.claude/launch.json`, `.claude/hooks/roadmap-reminder.sh`, `.github/workflows/ci.yml`, elenco delle migrazioni, e i comandi `git log`, `git status`, `git branch`, `git worktree list`, `git remote -v`. Nessun `.env` è stato aperto.

## In una frase

Monorepo del brand BLACK SHEEP (club night hip-hop e R&B del lunedì a Milano): una app di newsletter con iscrizione, lista eventi con pass QR e scanner alla porta, un sito single-page, e una cartella `spots/` con video Remotion. La produzione gira sul deploy del 2026-12-29, che contiene la correzione delle email mancanti (PR #20). Prova con Gmail riuscita lo stesso giorno; iCloud non provato.

## Cosa funziona oggi

- [Certo] La newsletter è in produzione su Vercel, deploy `dpl_5Y83A7c5w1Z7djq4yTq6ZfevCJPC` (commit `73598c7`, 2026-12-29), regione `dub1`. Contiene la PR #20, la conferma per gli scaduti, il bottone del genere leggibile e l'area admin chiusa a chi non ha fatto il login. Verificato dal vivo: pagine pubbliche 200, ogni pagina admin senza login rimanda al login, API admin e cron 401. **Per tornare indietro:** `vercel rollback https://blacksheep-iwn5erzqp-lorenzos-projects-0026e847.vercel.app` (`003ec58`, ma riapre il difetto dell'area admin).
- [Certo] **Costruito e non ancora online:** il link per la porta (`/newsletter/porta#codice`), gli avvisi dello scanner e le pagine nere corrette. Provato in locale con database finto e fotocamera finta, mai con un telefono vero.
- [Certo] Iscrizione con doppio opt-in, telefono e handle Instagram opzionali, invio newsletter a tutti i confermati (il tetto di 1000 righe di Supabase è risolto con `fetchAllRows`), solleciti di conferma, scadenza dei pending dopo 14 giorni.
- [Certo] Lista eventi con registrazione, pass PDF con QR firmato HMAC, scanner nell'admin che decide offline, anti-passback, scrittura su `event_attendance`. Fase 0 e quasi tutta la Fase 1 della roadmap sono spuntate.
- [Certo] Admin protetto da NextAuth v5 (un solo admin, dichiarato in roadmap), export CSV e XLSX, notifiche push (tabella `push_subscriptions`).
- [Certo] Il sito `apps/website` è online su `www.blacksheep-community.com`, deploy `dpl_2NScVVeanMTFKzFi1D6WvusSQwaQ` del 2026-12-29. `/newsletter` su quel dominio ora risponde 200 (prima 404). La home mostra «Coming Soon» di proposito (`middleware.ts`, variabile `SITE_PREVIEW_PASSWORD`).
- [Certo] `spots/` contiene un progetto Remotion con tutorial 3D da 45, 30 e 7 secondi e due spot da 30 secondi; la cronologia è in `spots/PROGRESS-V2.md`.

## Verifica del 2026-12-28 (sola lettura, ore 23:25)

Dettaglio e numeri completi in `docs/ROADMAP.md`, sezione "Serata del 28/12/2026".

- [Certo] Fino al 2026-12-29 in produzione c'era `dpl_EHLR46aDyo32q2n5Xcj66qhuEGoH`, creato il 2026-10-06 alle 09:22 UTC: nessun deploy tra le due date. Il codice era esattamente `966c9e4`: 496 file su 496 di newsletter e pacchetti hanno la stessa impronta (Vercel da solo non registra il commit, perché il deploy parte dalla CLI). URL per il rollback: `https://blacksheep-nteb6nmw8-lorenzos-projects-0026e847.vercel.app`.
- [Certo] Per la serata del 28/12 il bottone della newsletter pesa 29 iscritti su 220 (13,2%) e nessuno di loro ha ricevuto l'email. Nessuna delle 9 richieste di assistenza degli ultimi 7 giorni viene da lì.
- [Certo] Chi non ha ancora confermato e preme "Entra in lista" perde la richiesta: il codice non la salvava. Corretto con `d91b441`, online dal 2026-12-29.
- [Certo] Nessuna delle 7 persone che hanno scritto all'assistenza il 28/12 era in lista in quel momento (le altre 2 richieste sono del 23/12, per un'altra serata). Il gruppo più grande, 4 persone, non ha mai confermato pur avendo 3 o 4 email di conferma "delivered". [Ipotesi] Finiscono in Spam o Promozioni: da provare con un Gmail e un iCloud nuovi.
- [Probabile] A parte, 64 nuovi confermati sono fuori lista: molti possono credersi dentro, perché l'email di conferma della sola newsletter dice "Manca solo un click per entrare nella lista". Testo corretto con `d91b441`, online dal 2026-12-29.
- [Certo] Resend non è sul piano Free: 3.930 invii accettati il 28/12. Nome del piano e consumo del mese da leggere in Settings > Usage.
- [Certo] `send-followups` ed `expire-pending` girano: 263 solleciti alle 10 UTC e 448 scadenze alle 04 UTC. La migrazione `20260831` è quindi applicata.

## Cosa è aperto

Dalla roadmap del 2026-10-06 (checkbox non spuntate):

- Prova sul campo dello scanner con due telefoni, anche in modalità aereo. Il fix del doppio scan è provato solo in test con camera finta.
- Controlli in produzione mai fatti: prima esecuzione del cron `send-scheduled`; header `Permissions-Policy: camera=(self)` sulla pagina scan da Chrome su Android; impostare la regione Dublino nel dashboard Vercel.
- Accesso alla porta senza credenziali admin: da progettare, in attesa della scelta di Lorenzo (roadmap, Fase 1).
- Form evento che si svuota dopo un errore. Pass dal bottone della newsletter e "già registrato" sono corretti nella PR #20, online dal 2026-12-29.
- Cron `send-scheduled`: il claim `sent = true` avviene prima di leggere gli iscritti.
- Fasi 2-5 non iniziate (segmentazione, drop, automazioni AI, galleria foto). Fase 6 (multi-tenancy) bloccata finché non ci sono 10 conversazioni di validazione prezzo.
- Domande ai soci in `docs/DOMANDE-PER-IL-TEAM.md` (aggiornato al 2026-08-31), sezione risposte vuota.
- Test E2E Playwright dello scanner assenti nel progetto (la prova del 2026-12-29 sul link per la porta e' stata fatta con uno script a parte).
- **Attenzione:** `npm run test:e2e` in locale scrive dati di prova nel database indicato in `.env.local`. Prima di lanciarlo controlla che non sia quello di produzione.
- Sicurezza: 9 Medium e 9 Low/Info del security audit del 2026-05-05 senza conferma di chiusura; `npm audit` segnalava 13 problemi, 2 critici (next-auth / @auth/core), messi in Parcheggio.
- Stato del repo (letto il 2026-11-26): ramo `feat/blacksheep-list`, ultimo commit `f6b33b4` del 2026-10-06. Non tracciati o modificati: `spots/` (non tracciata per scelta dichiarata in `spots/PLAN-V2.md`), `_INDEX.md`, `_INDEX.base`, e modifiche a `.claude/launch.json`, `.gitignore`, `CLAUDE.md`, `PROMPT-BLACKSHEEP-REDESIGN.md`, `docs/ROADMAP.md`. Il contenuto di queste modifiche non è stato esaminato.
- Iscritti al 2026-12-29 [Certo]: 4753 righe, cioè 3987 confermati, 452 scaduti, 121 disiscritti, 107 bloccati, 86 in attesa. Nessun automatismo cancella iscritti: cambia solo lo stato.

## Prossimo passo

`master` contiene tutto il lavoro e non pubblica da solo: il deploy resta manuale per newsletter e sito. Il link per chi sta alla porta è costruito: va pubblicato e provato con un telefono vero prima di una serata.

## Come si avvia e dove gira

- Requisiti: Node 24.x, npm 11 (`packageManager: npm@11.8.0`), workspaces `apps/*` e `packages/*`, Turborepo.
- Comandi dalla radice: `npm run dev --workspace=apps/newsletter`, `npm run dev --workspace=apps/website`, `npm run build`, `npm run lint`, `npm run test`, `npm run typecheck`. Prima di dichiarare un task finito: `npm run build && npx tsc --noEmit && npm run lint` (regola di `CLAUDE.md`).
- Anteprima in Claude Code (`.claude/launch.json`): newsletter sulla porta 3210; `spots-studio` (Remotion Studio) sulla porta 3123.
- `spots/`: `npm --prefix spots run studio`; script `render`, `test` (node --test), `typecheck`.
- Produzione newsletter: Vercel, deploy manuale con la CLI, non da GitHub. Procedura guidata `scripts/deploy-prod.ps1` (PowerShell); il comando di fondo è `vercel deploy --prod --regions dub1` dalla radice. Il flag `--regions dub1` è necessario: il campo `regions` in `vercel.json` da solo non è stato rispettato (verificato il 2026-10-06). Il progetto Vercel è collegato in `.vercel/project.json`. Rollback: `vercel rollback <url del deploy precedente>`, vedi `docs/DEPLOY-PENDING.md`.
- L'app newsletter vive sotto il basePath `/newsletter`; `NEXT_PUBLIC_SITE_URL` deve finire con `/newsletter`.
- Cron (`apps/newsletter/vercel.json`): `send-scheduled` alle 08:00, `send-followups` alle 10:00, `expire-pending` alle 04:00 (UTC).
- Variabili d'ambiente (solo nomi, dal codice di `apps/newsletter/src`): `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `FOLLOW_UP_FROM_EMAIL`, `REPLY_TO_EMAIL`, `RESEND_WEBHOOK_SECRET`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_BASE_PATH`, `NEXT_PUBLIC_MAIN_SITE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH_B64`, `QR_SIGNING_SECRET`, `CRON_SECRET`, `BLACKSHEEP_LIST_ENABLED`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. `NEXTAUTH_SECRET` è citata in `docs/ROADMAP.md`. Esiste `.env.example` come modello (non aperto). Su Vercel la configurazione di produzione arriva solo dalle variabili del progetto; `.vercelignore` esclude i `.env` locali dal build.
- CI: `.github/workflows/ci.yml` (gitleaks, poi lint, typecheck, test) su push e pull request verso `main` e `master`. [Certo] Nel repo esiste `master`, non `main`.
- Hook: `.claude/hooks/roadmap-reminder.sh` legge `docs/ROADMAP.md`, `docs/DEPLOY-PENDING.md` e `docs/DOMANDE-PER-IL-TEAM.md` e inietta i prossimi task aperti a inizio sessione. Husky e lint-staged (prettier) sul commit.

## Mappa del codice

- `apps/newsletter/` — Next.js 16, React 19, Tailwind 4. `src/app/` ha le pagine `admin` (con `(dashboard)` e `login`), `confirm`, `events`, `pass`, `porta`, `privacy`, `unsubscribe`; `src/app/api/` ha `admin`, `auth`, `config`, `confirm`, `contact-help`, `cron`, `door`, `events`, `health`, `newsletter`, `push`, `subscribe`, `subscribers`, `unsubscribe`, `webhooks`. `src/lib/` ha `auth.ts`, `supabase.ts`, `resend.ts`, `send-batch.ts`, `email-campaign.ts`, `origin-check.ts`, `base-path.ts`, `qr-token.ts`, `event-pass.ts`, `fetch-all-rows.ts`, `contact-fields.ts`. Test con vitest e Playwright (`e2e/`). Dipendenze chiave: Supabase, Resend, next-auth beta, exceljs, pdf-lib, qrcode, jsqr, web-push, GSAP, react-hook-form, zod.
- `apps/website/` — Next.js, sito single-page, GSAP, Lenis, Three.js; test vitest e Playwright.
- `packages/shared/` — `BSLogo.tsx`, `brand.ts`, `design-system.css` (pacchetto `@blacksheep/shared`).
- `spots/` — progetto Remotion separato (`src/Root.tsx`, `src/kit`, `src/spots`, `scripts/`); documenti BRIEF-V2, BRIEF-V3, BRIEF-V4-DUE-SPOT, PLAN-V2, PROGRESS-V2, FLUSSI-UTENTE, HIGGSFIELD-REEL.
- `docs/` — roadmap, deploy, audit, piani, `docs/deploy/*.sql` (migrazioni di produzione e verifica schema), `docs/superpowers/` (spec e piano event features).
- `scripts/deploy-prod.ps1` — deploy guidato. `brand-assets/` — asset di brand.
- Punti d'ingresso: `apps/newsletter/src/app/layout.tsx` e `page.tsx`; rotte API sotto `src/app/api/`; `spots/src/index.ts` e `Root.tsx`.
- Worktree collegati (cartella `blacksheep-wt/` accanto al progetto): `blacksheep-mascot-trilemma` (ramo `experiment/mascot-canvas-v9`, ultimo commit 2026-05-07) e `blacksheep-prod-tmp` (HEAD staccato su `8aaa577`, 2026-04-13, con modifiche in corso su `globals.css`, `page.tsx`, `LandingMotion.tsx`).

## Dati e database

- Supabase (Postgres), regione West EU (Irlanda), dichiarata da Lorenzo il 2026-10-06. Tutto passa dalla service-role key; le RLS sono deny-anon (`docs/ROADMAP.md`, Fase 6).
- Migrazioni in `apps/newsletter/supabase/migrations/` (17 file, da `00000000_initial_schema.sql` a `20260919000000_subscribers_subscribed_at.sql`).
- Tabelle ricavate dalle migrazioni: `subscribers` (17 colonne in produzione, secondo la roadmap), `scheduled_newsletters`, `newsletter_campaigns`, `newsletter_campaign_recipients`, `list_events`, `list_event_registrations`, `contact_help_requests`, `pending_event_intents`, `event_attendance`, `push_subscriptions`. `subscribers` e `scheduled_newsletters` nascono dalla migrazione iniziale [Ipotesi].
- `docs/db-schema.md` è fermo al 2026-04-05 e non copre queste tabelle: usare le migrazioni come fonte.
- Verifica schema di produzione: `docs/deploy/verifica-schema.sql` (11 tabelle, 89 colonne, risultato atteso nessuna riga).
- Email: Resend, dominio di invio `blacksheep-community.com` già completo (DKIM, SPF, DMARC). Posta in arrivo via Cloudflare Email Routing.
