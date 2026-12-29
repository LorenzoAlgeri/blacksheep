---
title: "BLACK SHEEP — Indice documentazione"
type: project-index
project: "ClaudeCodeDevKitTools__projects__blacksheep"
kind: app
status: active
stack: [nextjs, react, typescript, supabase, resend, tailwind, vercel, turborepo, remotion]
docs_count: 54
tags: [project-index, blacksheep]
aliases: ["BLACK SHEEP Index", "blacksheep Index"]
created: 2026-10-07
updated: 2026-12-28
generator: obsidian-docs-map v1
---

# BLACK SHEEP

> [!abstract] In breve
> Monorepo Turborepo per il brand BLACK SHEEP (club night hip-hop/R&B del lunedì a Milano): `apps/newsletter` (landing, newsletter, admin, lista eventi con QR check-in), `apps/website` (sito single-page) e `packages/shared` (design system). Stack dichiarato in `CLAUDE.md`: Next.js 16, React 19, TypeScript strict, Tailwind 4, Supabase, Resend, NextAuth v5, deploy manuale con Vercel CLI. La cartella `spots/` è un progetto Remotion separato per spot video e format Instagram.
> [Certo] Stato letto il 2026-11-26: ultimo commit `f6b33b4` del 2026-10-06 (51 giorni prima), branch `feat/blacksheep-list`; in produzione il deploy `dpl_EHLR46aD` (SHA `966c9e4`, regione `dub1`), verificato dal vivo il 2026-10-06. `docs/ROADMAP.md` (2026-10-06) indica come prossimo passo la prova sul campo dello scanner con due telefoni. La Fase 6 (multi-tenancy) è bloccata in attesa di 10 conversazioni di validazione prezzo. Lo stato sintetico, l'avvio e la mappa del codice sono in `docs/STATO.md` (2026-11-26).

> [!tip] Da dove partire
>
> 1. [STATO](docs/STATO.md) — stato al 2026-12-28 per produzione, email e cron (resto al 2026-11-26), avvio, variabili d'ambiente per nome, mappa del codice, dati
> 2. [CLAUDE.md](CLAUDE.md): riscritto il 2026-11-27: contesto e vincoli chiusi, regola zero (roadmap come fonte unica del lavoro), comandi, regole del codice, deploy, cosa chiedere prima di fare (nessun README in radice)
> 3. [ROADMAP](docs/ROADMAP.md) — fonte unica del lavoro: fasi 0-6, decisioni aperte, parcheggio (2026-10-06)
> 4. [DEPLOY-PENDING](docs/DEPLOY-PENDING.md) — migrazioni, env, DNS, cron e storico dei deploy di produzione
> 5. [DOMANDE-PER-IL-TEAM](docs/DOMANDE-PER-IL-TEAM.md) — decisioni di prodotto che dipendono dai soci
> 6. [Spec eventi e presenze](docs/superpowers/specs/2026-05-09-event-features-design.md) — auto-iscrizione, scadenza iscrizioni, presenze admin
> 7. [PROGRESS-V2](spots/PROGRESS-V2.md) — cronologia e stato reale degli spot video in `spots/`

## Mappa della documentazione

### Panoramica e setup

| Documento                                          | Contenuto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Aggiornato |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [STATO](docs/STATO.md)                             | Verifica in produzione del 2026-12-28 (email mancanti, cron, deploy) e stato al 2026-11-26 in forma standard: cosa funziona, cosa è aperto, avvio e produzione, variabili d'ambiente per nome, mappa del codice, tabelle e migrazioni, worktree                                                                                                                                                                                                                                                                                                                                                                         | 2026-11-26 |
| [Diario 2026-12-28](_DIARIO/2026-12-28.md)         | Voce della sessione: diagnosi delle email mancanti della serata del 28/12, decisioni e lavoro che resta                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 2026-12-28 |
| [Diario 2026-12-29](_DIARIO/2026-12-29.md)         | Voce della sessione: preparazione del deploy della PR #20 e ordine della prova dal vivo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 2026-12-29 |
| [Mappa del codice](graphify-out/GRAPH_REPORT.md)   | Resoconto generato da Graphify: moduli principali e relazioni nel codice; si rigenera con `graphify update .`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 2026-12-28 |
| [CLAUDE.md](CLAUDE.md)                             | Riscritto il 2026-11-27: monorepo Turborepo e stack, cosa fa e chi lo usa (dati personali degli iscritti), vincoli chiusi (Fase 6 bloccata, guscio Capacitor archiviato, sei campagne non rimandate), regola zero (leggere `docs/STATO.md` e `docs/ROADMAP.md`, niente lavoro fuori roadmap, `docs/DOMANDE-PER-IL-TEAM.md` quando si parla con i soci), documenti cardine, comandi `npm run`, struttura, regole del codice verificabili (Zod, honeypot, `escapeHtml`, cancello admin, base path, cron), deploy manuale con `scripts/deploy-prod.ps1` e `--regions dub1`, elenco "Fermati e chiedi prima di" e sicurezza | 2026-11-27 |
| [AGENTS.md](AGENTS.md)                             | Stub di 3 righe che rimanda a `CLAUDE.md`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 2026-04-04 |
| [README app newsletter](apps/newsletter/README.md) | Boilerplate create-next-app, nessuna informazione specifica del progetto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 2026-04-04 |
| [README app website](apps/website/README.md)       | Boilerplate create-next-app identico a quello di newsletter                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 2026-04-09 |
| [AGENTS.md newsletter](apps/newsletter/AGENTS.md)  | Blocco standard `nextjs-agent-rules`: leggere `node_modules/next/dist/docs/` prima di scrivere codice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 2026-04-04 |
| [CLAUDE.md newsletter](apps/newsletter/CLAUDE.md)  | Una riga: importa `AGENTS.md`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 2026-04-04 |
| [AGENTS.md website](apps/website/AGENTS.md)        | Stesso blocco `nextjs-agent-rules` di newsletter (duplicato)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 2026-04-09 |
| [CLAUDE.md website](apps/website/CLAUDE.md)        | Una riga: importa `AGENTS.md`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 2026-04-09 |
| [README foto spots](spots/public/photos/README.md) | Segnaposto di una riga: cartella per foto flash verticali (>= 1080 px lato corto), vuota finché non arrivano                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 2026-10-06 |

### Architettura e decisioni

| Documento                                                                          | Contenuto                                                                                                                                                                                                                                  | Aggiornato |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| [Design landing newsletter v3](docs/plans/2026-04-04-newsletter-landing-design.md) | "Backstage Pass": palette nero/crema, layout mobile 480px, flusso dati double opt-in, DB, sicurezza, criteri di successo. Status Approved (2026-04-04)                                                                                     | 2026-04-04 |
| [Design website](docs/plans/2026-04-09-website-design.md)                          | "Chrome Noir Editorial": hero SVG, 7 sezioni, animazioni GSAP/Lenis, palette navy, budget JS < 150KB gzip. Status Draft, mai marcato approvato                                                                                             | 2026-04-09 |
| [Firma di prodotto](docs/design/2026-11-30-firma/FIRMA.md)                         | Proposta del 2026-11-30 (skill `pixlpin-firma`): 44 elementi di interazione e animazione da pixlpin.com su tre livelli (base, firma, grafica), 67 riferimenti, quattro ondate; fuori roadmap, in Parcheggio finché Lorenzo non la promuove | 2026-11-30 |
| [Track B v2 design](apps/newsletter/docs/design/2026-05-05-track-b-v2-design.md)   | Refactor estetico/motion in 8 obiettivi (scroll, mascotte solo intro, EventCard, eventi START/REVEAL/END/BYPASS, 11 motion token); 573/574 test, E2E non eseguiti                                                                          | 2026-05-06 |
| [STYLE v1 spot](spots/legacy/STYLE-v1.md)                                          | Regole di stile v1 degli spot (nero/giallo/blu, tipografia kinetic, HUD mono) con colori campionati; sostituito da BRIEF-V2.md il 2026-10-06 dopo il rigetto dello spot 1 v1 da parte di Lorenzo; archiviato in legacy/                    | 2026-10-06 |

### Pianificazione e fasi

| Documento                                                                                   | Contenuto                                                                                                                                                                                                                                                                 | Aggiornato |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [ROADMAP](docs/ROADMAP.md)                                                                  | Direzione SaaS (case study), Fase 0 chiusa, Fase 1 QR check-in quasi chiusa, Fasi 2-5, Fase 6 bloccata, sezione "Trovati strada facendo", decisioni aperte D1-D3 (D4 Capacitor deciso e archiviato il 2026-09-18), parcheggio (dal 2026-11-30 anche la firma di prodotto) | 2026-11-30 |
| [DOMANDE-PER-IL-TEAM](docs/DOMANDE-PER-IL-TEAM.md)                                          | Domande aperte ai soci per area (lista, QR all'ingresso, WhatsApp, foto, anticipo, admin, SaaS); sezione risposte vuota                                                                                                                                                   | 2026-08-31 |
| [Piano landing newsletter](docs/plans/2026-04-04-newsletter-landing-plan.md)                | 11 task per la landing (foundation, API subscribe/confirm, landing, NextAuth, admin, compose/send) con codice per step                                                                                                                                                    | 2026-04-04 |
| [Piano website](docs/plans/2026-04-09-website-plan.md)                                      | 15 task per `apps/website`: file map, componenti per sezione, animazioni, polish responsive, audit performance                                                                                                                                                            | 2026-04-09 |
| [Piano segmentazione e tag](docs/plans/2026-04-26-segmentation-and-tagging.md)              | 3 fasi: tag M:N sugli iscritti, search bar, filtri audience all'invio; decisioni D1-D7 da confermare. La roadmap lo indica ancora da eseguire                                                                                                                             | 2026-05-01 |
| [Piano event features](docs/superpowers/plans/2026-05-09-event-features-plan.md)            | 16 task: migrazioni, endpoint register-and-subscribe, hook, dialog, scadenza iscrizioni, presenze admin, export Excel                                                                                                                                                     | 2026-05-09 |
| [Piano link per la porta](docs/superpowers/plans/2026-12-29-link-porta-plan.md)             | Passi del link firmato per chi sta alla porta: tutti fatti e online, manca la prova con un telefono vero.                                                                                                                                                                 |
| [Piano fix urgenti scan e iscrizioni](docs/plans/2026-10-05-fix-urgenti-scan-iscrizioni.md) | Piano TDD in 6 task: doppio scan QR, form senza esito dopo gender, cron fermo a 1000 righe, header camera. Intestazione "SOLO PIANO" non aggiornata                                                                                                                       | 2026-10-06 |
| [POLISH-CHECKLIST radice](POLISH-CHECKLIST.md)                                              | 9 voci di polish pre-merge su `feat/blacksheep-list` (UX, `!important`, timeout EventsListGate, seed-local.sql, falsi positivi eslint); nessuna spuntata                                                                                                                  | 2026-05-04 |
| [POLISH-CHECKLIST newsletter](apps/newsletter/POLISH-CHECKLIST.md)                          | 3 gap admin pre-deploy: rate limiting in-memory da migrare a Redis/Upstash, avviso scadenza sessione JWT, tabella `admin_audit_log`; nessuna spuntata                                                                                                                     | 2026-05-04 |
| [Brief v2 spot](spots/BRIEF-V2.md)                                                          | Brief del 2026-10-06 per 3 spot e 3 format IG; i §9-§10 sono sostituiti da BRIEF-V3                                                                                                                                                                                       | 2026-10-06 |
| [Brief v1 spot](spots/legacy/brief-v1.md)                                                   | Brief spot del 2026-10-05 (HEAD `54cec03`), funzionalità F1-F10 con file:riga; archiviato dopo il rigetto dello spot 1 v1                                                                                                                                                 | 2026-10-06 |
| [PLAN-V2 spot](spots/PLAN-V2.md)                                                            | Piano Remotion in 12 task (kit, moduli puri TDD, spot B/A/D, format, QA, render); Task 8-12 sostituiti dal piano v3                                                                                                                                                       | 2026-10-06 |

### Guide operative e procedure

| Documento                                                                    | Contenuto                                                                                                                                                                                                                                                                                                               | Aggiornato |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [DEPLOY-PENDING](docs/DEPLOY-PENDING.md)                                     | Checklist deploy manuale con Vercel CLI: migrazioni Supabase, env (`QR_SIGNING_SECRET`, `CRON_SECRET`), DNS Resend, cron, ordine dei passi, rollback; deploy del 2026-09-20 e 2026-10-06. SQL collegati: [migrazioni-prod.sql](docs/deploy/migrazioni-prod.sql), [verifica-schema.sql](docs/deploy/verifica-schema.sql) | 2026-10-06 |
| [PHASE-13-ROLLBACK](apps/newsletter/docs/deployment/PHASE-13-ROLLBACK.md)    | Rollback del flag `BLACKSHEEP_LIST_ENABLED`: 4 scenari (bug prod, flag errato, DB corrotto, reputazione Resend) e checklist pre-flag-on                                                                                                                                                                                 | 2026-05-06 |
| [Prompt newsletter writer](apps/newsletter/docs/PROMPT-NEWSLETTER-WRITER.md) | Prompt per LLM copywriter: tone of voice, genera oggetto (max 60 car.), titolo (max 80) e body con `{{name}}` per `/admin/compose`                                                                                                                                                                                      | 2026-08-31 |
| [Prompt newsletter ideas](apps/newsletter/docs/PROMPT-NEWSLETTER-IDEAS.md)   | Prompt per LLM: idee di newsletter per categoria, formato a 7 campi, calendario editoriale a 4 settimane                                                                                                                                                                                                                | 2026-08-31 |

### Specifiche, API e dati

| Documento                                                                         | Contenuto                                                                                                                                     | Aggiornato |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [Database schema](docs/db-schema.md)                                              | Schema Supabase di `subscribers` e `scheduled_newsletters` (colonne, indici, trigger, CHECK) e 2 migrazioni di aprile; fermo al 2026-04-05    | 2026-04-05 |
| [Spec event features](docs/superpowers/specs/2026-05-09-event-features-design.md) | Tabella `pending_event_intents` con auto-iscrizione, deadline iscrizioni, presenze admin con export Excel; note di sicurezza. Status Approved | 2026-05-09 |
| [Spec link per la porta](docs/superpowers/specs/2026-12-29-link-porta-design.md)  | Link per serata che apre solo lo scanner, senza password: regole, scadenza a 12 ore dalla fine, limiti, prova del 29/12.                      |
| [FLUSSI-UTENTE](spots/FLUSSI-UTENTE.md)                                           | Flusso A (iscrizione) e B (entra in lista, casi 3a-3e) verificati nel codice il 2026-10-06, con testi reali e riferimenti file:riga           | 2026-10-06 |
| [Brief v3 tutorial](spots/BRIEF-V3.md)                                            | Spec del tutorial 45 s (24 battute, 1350 frame, 128 BPM, 30 fps) con cutdown 30 s e story 7,5 s; v3.2                                         | 2026-10-06 |
| [Brief v4 due spot](spots/BRIEF-V4-DUE-SPOT.md)                                   | Spec di due spot da 30 s (16 battute): iscrizione newsletter e entra in lista, riuso scene, piano                                             | 2026-10-06 |

### Test e qualità

| Documento                                                                               | Contenuto                                                                                                                 | Aggiornato |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [Security audit 2026-05-05](apps/newsletter/docs/security/SECURITY-AUDIT-2026-05-05.md) | Audit di `apps/newsletter`: 2 Critical e 8 High corretti, 9 Medium e 9 Low/Info in TODO (SEC-MED-01..09); 578 test vitest | 2026-05-05 |
| [Audit post-upgrade](docs/audit-post-upgrade.md)                                        | Scorecard dopo le 5 fasi di upgrade: media 2.8 -> 4.1/5 su 16 aree; 38 test, 19 route, CI; miglioramenti futuri           | 2026-04-05 |
| [Audit completo via skills](docs/audit-2026-04-05.md)                                   | Audit pre-upgrade su 16 aree, media 2.8/5, Testing 0/5 e GDPR 2/5; superato da `audit-post-upgrade.md`                    | 2026-04-05 |
| [Responsive audit](docs/responsive-audit.md)                                            | Diagnosi del 2026-04-07 su landing, menu admin e email dark mode: 10 problemi per gravità; solo analisi                   | 2026-04-07 |

### Log, handoff e cronologia

| Documento                                                             | Contenuto                                                                                                                                                              | Aggiornato |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [PROGRESS-V2](spots/PROGRESS-V2.md)                                   | Registro del 2026-10-06: task completati, ruling, cambio di rotta al tutorial 3D, revisioni di Lorenzo, suoni, bug testo da compositor CSS, render finale di nove file | 2026-10-06 |
| [HIGGSFIELD-REEL](spots/HIGGSFIELD-REEL.md)                           | Diario di 11 iterazioni di un reel 9:16 con Higgsfield/Seedance 2.5: costi in crediti, prompt, lezioni, montaggio audio                                                | 2026-10-06 |
| [Mascot intro RECAP](apps/newsletter/docs/mascot-iterations/RECAP.md) | Diario di 9 iterazioni (V0-V8) di `MascotteIntro`; trilemma smooth/luccichio/no boot delay irrisolto                                                                   | 2026-05-06 |
| [Mascot intro V9](apps/newsletter/docs/mascot-iterations/V9.md)       | Iterazione canvas con DPR cap 2 e placeholder frame 0 (branch `experiment/mascot-canvas-v9`); verifica visiva in attesa                                                | 2026-05-07 |
| [Report newsletter completo](docs/report-newsletter-completo.md)      | Report del 2026-04-04: stack con versioni, 20 commit, struttura codebase, sicurezza, go-live, stima 52-76h                                                             | 2026-04-04 |

### Configurazione Claude

Cartella `.claude/` nascosta: Obsidian non la mostra di default.

| Documento                                                    | Contenuto                                                                                                                                            | Aggiornato |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [Comando deploy-preview](.claude/commands/deploy-preview.md) | Comando slash: build, tsc, lint, commit e push, attesa del link preview Vercel                                                                       | 2026-04-04 |
| [Comando new-feature](.claude/commands/new-feature.md)       | Comando slash: workflow feature in 6 passi con skill Superpowers                                                                                     | 2026-04-04 |
| [PROMPT redesign](PROMPT-BLACKSHEEP-REDESIGN.md)             | Sei prompt per Claude Code (layout landing, animazione, admin settings, email, pagina conferma, video mask reveal), generati da Cowork il 2026-04-07 | 2026-09-21 |
| [PROMPT mascotte intro](PROMPT-MASCOTTE-INTRO.md)            | Prompt per intro mascotte via canvas + sprite sheet WebP (120 frame), timeline GSAP target 5,5s; solo implementazione locale                         | 2026-05-01 |

## Struttura del progetto

```text
blacksheep/
├── apps/
│   ├── newsletter/     # landing, newsletter, admin, lista eventi (Next.js, Supabase) - 11 .md
│   └── website/        # sito single-page - 3 .md (AGENTS, CLAUDE, README)
├── packages/shared/    # design system e brand constants
├── docs/               # stato, roadmap, deploy, audit, schema DB, piani - 17 .md
│   └── deploy/         # 2 .sql (non .md): migrazioni-prod, verifica-schema
├── spots/              # progetto Remotion: spot video e format IG - 10 .md (esclusi dal conteggio i .md generati in out/: 4 file)
├── .claude/            # comandi e hook (roadmap-reminder.sh) - 2 .md
├── brand-assets/       # asset di brand
├── scripts/            # script di supporto
└── (radice)            # CLAUDE.md, AGENTS.md, POLISH-CHECKLIST, PROMPT-* - 5 .md
```

## Stato e lacune

> [!warning] Lacune (verificate il 2026-11-26)
>
> - [2026-11-26] Il progetto non ha commit dal 2026-10-06 (51 giorni). Restano non salvati in commit: `spots/` (non tracciata per scelta dichiarata in `spots/PLAN-V2.md`), `_INDEX.md`, `_INDEX.base` e modifiche a `.claude/launch.json`, `.gitignore`, `CLAUDE.md`, `PROMPT-BLACKSHEEP-REDESIGN.md`, `docs/ROADMAP.md`.
> - [2026-11-26] La CI (`.github/workflows/ci.yml`) usa Node 20 e parte su `main` e `master`, mentre `package.json` dichiara `engines.node` 24.x e il ramo di lavoro è `feat/blacksheep-list`.
> - [2026-11-26] Le voci aperte della ROADMAP del 2026-10-06 (prova scanner con due telefoni, prime esecuzioni dei cron, migrazione `20260831` non confermata) non risultano chiuse in nessun documento successivo.
> - [2026-11-26] Non è documentato se `apps/website` sia pubblicato: la ROADMAP tratta solo la newsletter.
> - Nessun README di progetto in radice; i README di `apps/newsletter` e `apps/website` sono boilerplate create-next-app. Lo stato si ricava da `docs/ROADMAP.md` e `docs/DEPLOY-PENDING.md`.
> - `docs/db-schema.md` è fermo al 2026-04-05, mentre la ROADMAP cita 17 colonne su `subscribers` e più tabelle: schema obsoleto.
> - `docs/audit-2026-04-05.md` è superato da `docs/audit-post-upgrade.md` (stesso giorno, punteggi pre-upgrade). Il secondo è a sua volta del 2026-04-05 e precede il [Security audit](apps/newsletter/docs/security/SECURITY-AUDIT-2026-05-05.md), che lascia 9 Medium e 9 Low/Info in TODO senza conferma di chiusura.
> - `docs/plans/2026-10-05-fix-urgenti-scan-iscrizioni.md` dichiara "SOLO PIANO", ma la ROADMAP del 2026-10-06 riporta i fix come eseguiti.
> - `docs/plans/2026-04-09-website-design.md` è in Draft e non risulta mai approvato.
> - `docs/DEPLOY-PENDING.md`: la migrazione `20260831000000_subscriber_sunset_status.sql` risulta ancora non spuntata.
> - Le due POLISH-CHECKLIST hanno tutte le voci non spuntate; lo stato reale non è verificabile dai soli documenti.
> - `PROMPT-BLACKSHEEP-REDESIGN.md` e `PROMPT-MASCOTTE-INTRO.md` sono prompt di lavoro senza stato dichiarato [Ipotesi: già eseguiti]; il secondo cita pnpm mentre `CLAUDE.md` usa npm; il primo cita `C:\Users\algeri\Downloads\...mp4` (file dichiarato non accessibile da Cowork) [Ipotesi: percorso di un'altra macchina o di un altro profilo utente]. Aggiornamento 2026-10-07: i percorsi `C:\Users\algeri` sono stati sostituiti con il profilo attuale in file di configurazione, script e documenti (backup in `~/.claude/backups/old-profile-2026-10-07`); restano invariati in log, export, archivi e collegamenti `.lnk`.
> - `spots/`: BRIEF-V2 e PLAN-V2 sono sostituiti solo in parte da BRIEF-V3 (§9-§10 e Task 8-12); `legacy/brief-v1.md` e `legacy/STYLE-v1.md` sono superati. Lo stato di `spots/` è ricostruibile solo da `PROGRESS-V2.md`; `spots/public/photos/` è vuota.
> - `AGENTS.md` e `CLAUDE.md` di newsletter e website duplicano lo stesso stub.
> - `spots/out/` contiene 4 .md di output di render/bundle (`REPORT.md`, `legacy/out/REPORT.md`, due README duplicati di `photos/`) non mappati perché artefatti di build (cartella `out/` ignorata da git, dichiarato in `spots/HIGGSFIELD-REEL.md`).

## Relazioni

Repository git (branch `feat/blacksheep-list`, remote origin su GitHub) che contiene i sotto-progetti `apps/newsletter`, `apps/website` e `spots/`; quest'ultima è untracked per scelta di Lorenzo (dichiarato in `spots/PLAN-V2.md`). Verificato il 2026-11-26 con `git worktree list`: due worktree di questo repository stanno nella cartella `blacksheep-wt`, accanto al progetto: `blacksheep-mascot-trilemma` (branch `experiment/mascot-canvas-v9`) e `blacksheep-prod-tmp` (HEAD staccato su `8aaa577`). Due copie vecchie senza git, `blacksheep-aesthetic` e `blacksheep-aesthetic-v2`, stanno in `Documents\_archivio\progetti`. I prompt storici (`PROMPT-*BLACKSHEEP*`, `PROMPT-MOTION-*`, `ROADMAP-WEBSITE-V2.md`, `AUDIT-BRIEFING-BLACKSHEEP.md`) stanno in `ClaudeCodeDevKitTools\prompts`. Nessuna relazione nota con altri progetti dell'area di lavoro.

- Scheda nel second brain: [Projects/blacksheep](file:///C:/Users/lorenzo.algeri/Documents/second-brain/Projects/blacksheep/README.md). Area: Clienti e prodotti.

## Manutenzione

Indice generato il 2026-10-07 e aggiornato il 2026-11-26 e il 2026-11-27 (obsidian-docs-map v1). Il 2026-11-27: riscritta la riga di `CLAUDE.md` (file riscritto lo stesso giorno), tolto l'avviso sui riferimenti a file inesistenti. Rigenerarlo quando la documentazione cambia in modo sostanziale. Il file `_INDEX.base` accanto a questo indice offre una vista tabellare dinamica di tutti i `.md` del progetto (solo in Obsidian).

%%
generator: obsidian-docs-map v1 — digest: ClaudeCodeDevKitTools**projects**blacksheep.json — file mappati: 48
%%
