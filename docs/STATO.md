# Stato di BLACK SHEEP

Aggiornato al 2026-12-01 (firma di prodotto nel ramo `feat/firma-pixlpin`, PR #19, non ancora in produzione). Stato precedente del 2026-11-26. Fonti: `docs/ROADMAP.md` (2026-10-06), `docs/DEPLOY-PENDING.md` (2026-10-06), `CLAUDE.md`, `_INDEX.md`, `package.json` (radice, newsletter, website, spots), `apps/newsletter/vercel.json`, `scripts/deploy-prod.ps1`, `.claude/launch.json`, `.claude/hooks/roadmap-reminder.sh`, `.github/workflows/ci.yml`, elenco delle migrazioni, e i comandi `git log`, `git status`, `git branch`, `git worktree list`, `git remote -v`. Nessun `.env` è stato aperto.

## In una frase

Monorepo del brand BLACK SHEEP (club night hip-hop e R&B del lunedì a Milano): una app di newsletter con iscrizione, lista eventi con pass QR e scanner alla porta, un sito single-page, e una cartella `spots/` con video Remotion. La produzione gira, ma l'ultimo lavoro risale a 51 giorni fa.

## Cosa funziona oggi

- [Certo] La newsletter è in produzione su Vercel, deploy `dpl_EHLR46aD` (SHA `966c9e4`), con funzioni nella regione `dub1`. Verificato dal vivo il 2026-10-06 secondo `docs/ROADMAP.md`.
- [Certo] Iscrizione con doppio opt-in, telefono e handle Instagram opzionali, invio newsletter a tutti i confermati (il tetto di 1000 righe di Supabase è risolto con `fetchAllRows`), solleciti di conferma, scadenza dei pending dopo 14 giorni.
- [Certo] Lista eventi con registrazione, pass PDF con QR firmato HMAC, scanner nell'admin che decide offline, anti-passback, scrittura su `event_attendance`. Fase 0 e quasi tutta la Fase 1 della roadmap sono spuntate.
- [Certo] Admin protetto da NextAuth v5 (un solo admin, dichiarato in roadmap), export CSV e XLSX, notifiche push (tabella `push_subscriptions`).
- [Probabile] Il sito `apps/website` esiste con test e e2e. Lo stato in produzione non è documentato: la roadmap parla solo della newsletter. Vedi "Cosa è aperto".
- [Certo] `spots/` contiene un progetto Remotion con tutorial 3D da 45, 30 e 7 secondi e due spot da 30 secondi; la cronologia è in `spots/PROGRESS-V2.md`.

## Firma di prodotto (2026-12-01)

- [Certo] Le quattro ondate di `docs/design/2026-11-30-firma/FIRMA.md` sono nel ramo `feat/firma-pixlpin`, PR #19 verso `feat/blacksheep-list`: 33 elementi fatti, 7 in parte, 4 fuori perimetro (F19, F21, G6, G7). Esito per elemento in fondo a `FIRMA.md`.
- [Certo] Dipendenza nuova: `motion` in `apps/newsletter`. Nessuna migrazione, nessuna variabile d'ambiente, nessun cambio a `vercel.json`, NextAuth o cron.
- [Certo] Build, typecheck e lint passano alla radice del worktree il 2026-12-01 (lint della newsletter: 0 errori, 17 avvisi).
- [Certo] La suite di test non ha un risultato valido: il 2026-12-01 il PC aveva meno di 1 GB di memoria libera per le altre sessioni aperte, e Vitest non riusciva ad avviare i processi dei test (49 file su 124 eseguiti, 31 test falliti, 24 per tempo scaduto). Da rilanciare a macchina libera prima del merge, comando nella PR.
- [Certo] Chiuso nel ramo il task del form evento che si svuotava dopo un errore (elemento B10).
- Il deploy lo fa Lorenzo dopo la revisione della PR: merge, `npm ci`, `scripts/deploy-prod.ps1`.

## Cosa è aperto

Dalla roadmap del 2026-10-06 (checkbox non spuntate):

- Prova sul campo dello scanner con due telefoni, anche in modalità aereo. Il fix del doppio scan è provato solo in test con camera finta.
- Controlli in produzione mai fatti: prima esecuzione dei cron `send-scheduled`, `send-followups`, `expire-pending`; header `Permissions-Policy: camera=(self)` sulla pagina scan da Chrome su Android; impostare la regione Dublino nel dashboard Vercel.
- `docs/DEPLOY-PENDING.md`: la migrazione `20260831000000_subscriber_sunset_status.sql` è ancora non spuntata, e non è provata dalle query di verifica. Se manca, `expire-pending` fallisce a ogni scrittura.
- Pass sulla pagina di conferma da link email e sulla schermata "già in lista"; form evento che si svuota dopo un errore (risolto nel ramo `feat/firma-pixlpin`, PR #19, non ancora in produzione); bottone "ISCRIVITI" che promette un'email che nessun codice invia; "già registrato" che non rimanda il pass.
- Cron `send-scheduled`: il claim `sent = true` avviene prima di leggere gli iscritti.
- Fasi 2-5 non iniziate (segmentazione, drop, automazioni AI, galleria foto). Fase 6 (multi-tenancy) bloccata finché non ci sono 10 conversazioni di validazione prezzo.
- Domande ai soci in `docs/DOMANDE-PER-IL-TEAM.md` (aggiornato al 2026-08-31), sezione risposte vuota.
- Test E2E Playwright dello scanner assenti.
- Sicurezza: 9 Medium e 9 Low/Info del security audit del 2026-05-05 senza conferma di chiusura; `npm audit` segnalava 13 problemi, 2 critici (next-auth / @auth/core), messi in Parcheggio.
- Stato del repo (letto il 2026-11-26): ramo `feat/blacksheep-list`, ultimo commit `f6b33b4` del 2026-10-06. Non tracciati o modificati: `spots/` (non tracciata per scelta dichiarata in `spots/PLAN-V2.md`), `_INDEX.md`, `_INDEX.base`, e modifiche a `.claude/launch.json`, `.gitignore`, `CLAUDE.md`, `PROMPT-BLACKSHEEP-REDESIGN.md`, `docs/ROADMAP.md`. Il contenuto di queste modifiche non è stato esaminato.
- `.github/workflows/ci.yml` usa Node 20 mentre `package.json` dichiara `engines.node: 24.x`. [Probabile] CI e produzione non sono allineate.
- Il sito `apps/website` ha dei branch dedicati (`website/cinematic-overhaul`); non si ricava dai documenti se sia pubblicato e dove. Non determinabile.

## Prossimo passo

Secondo `docs/ROADMAP.md` (2026-10-06): prova sul campo con due telefoni e controlli nei dashboard Resend e Vercel (log dei cron, header sulla pagina scan). Prima di ogni altra cosa, [Ipotesi] conviene applicare o verificare la migrazione `20260831` con `docs/deploy/verifica-schema.sql` (risultato atteso: nessuna riga).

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

- `apps/newsletter/` — Next.js 16, React 19, Tailwind 4. `src/app/` ha le pagine `admin` (con `(dashboard)` e `login`), `confirm`, `events`, `pass`, `privacy`, `unsubscribe`; `src/app/api/` ha `admin`, `auth`, `config`, `confirm`, `contact-help`, `cron`, `events`, `health`, `newsletter`, `push`, `subscribe`, `subscribers`, `unsubscribe`, `webhooks`. `src/lib/` ha `auth.ts`, `supabase.ts`, `resend.ts`, `send-batch.ts`, `email-campaign.ts`, `origin-check.ts`, `base-path.ts`, `qr-token.ts`, `event-pass.ts`, `fetch-all-rows.ts`, `contact-fields.ts`. Test con vitest e Playwright (`e2e/`). Dipendenze chiave: Supabase, Resend, next-auth beta, exceljs, pdf-lib, qrcode, jsqr, web-push, GSAP, react-hook-form, zod.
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
