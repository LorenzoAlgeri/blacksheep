# CLAUDE.md: BLACK SHEEP

> **Stack**: monorepo Turborepo con workspace npm. Next.js (App Router, TypeScript strict, React 19), Tailwind, Supabase, Resend, NextAuth v5 (solo admin), Remotion per i video.
> **Tipo**: newsletter con lista eventi e scanner QR, sito single-page, spot video
> **Dove gira**: Vercel (deploy manuale dalla CLI) + Supabase

## Contesto e vincoli chiusi

- **Cosa fa**: per il club night BLACK SHEEP (lunedì, Milano) raccoglie iscritti con doppio opt-in, manda le newsletter, gestisce la lista ospiti con pass QR e scanner alla porta, e produce spot video.
- **Chi lo usa**: il team del locale (admin e scanner alla porta) e il pubblico (iscrizione, registrazione agli eventi). Gli iscritti hanno email, telefono, Instagram e genere: sono dati personali.
- **Vincoli già decisi, da non riaprire**: la Fase 6 (multi-tenancy) resta bloccata finché non si fanno 10 conversazioni sul prezzo; il guscio mobile Capacitor è archiviato (ramo `archive/capacitor-shell`); le sei campagne mandate solo ai primi mille iscritti non si rimandano.

## Regola zero

1. A inizio sessione leggi `docs/STATO.md` e `docs/ROADMAP.md`. La roadmap è la fonte unica del lavoro da fare.
2. Non proporre lavoro che non sia nella roadmap. Un'idea nuova va nella sezione "Parcheggio" con il motivo, non in una fase.
3. Chi chiude un task spunta la casella in `docs/ROADMAP.md` nello stesso commit del codice e aggiorna la data in cima.
4. Quando Lorenzo parla con i soci, "i ragazzi", il team o il locale, apri `docs/DOMANDE-PER-IL-TEAM.md` e presenta le domande aperte in italiano semplice, senza gergo, dalle più bloccanti. Una scelta di prodotto che dipende dai soci diventa una domanda in quel file, nello stesso commit del codice che la solleva.
5. Workflow per ogni modifica: `superpowers:brainstorming`, piano, `superpowers:test-driven-development`, verifica. Un bug si affronta con `superpowers:systematic-debugging`.
6. Una skill si usa solo se compare nell'elenco skill della sessione; quelle dei plugin hanno il prefisso (`superpowers:`, `vercel:`).
7. Prima di scrivere codice Next.js leggi la guida in `node_modules/next/dist/docs/`: questa versione di Next ha cambiamenti rispetto a quella che conosci (lo dice `apps/*/AGENTS.md`).

## Documenti cardine

| File                                                         | Quando leggerlo                                                                  |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `docs/STATO.md`                                              | A inizio sessione: stato, avvio, variabili d'ambiente per nome, mappa del codice |
| `docs/ROADMAP.md`                                            | A inizio sessione: fasi, task con casella, decisioni aperte, parcheggio          |
| `docs/DEPLOY-PENDING.md`                                     | Prima di ogni deploy: migrazioni, variabili, cron, ordine dei passi, rollback    |
| `docs/DOMANDE-PER-IL-TEAM.md`                                | Quando Lorenzo parla con i soci                                                  |
| `docs/superpowers/specs/` e `docs/superpowers/plans/`        | Prima di toccare eventi, pass, presenze                                          |
| `docs/plans/2026-04-09-website-design.md`                    | Prima di toccare `apps/website`: design del sito, in bozza e mai approvato       |
| `apps/newsletter/docs/security/SECURITY-AUDIT-2026-05-05.md` | Prima di lavori su sicurezza: voci ancora aperte                                 |
| `apps/newsletter/supabase/migrations/`                       | Per lo schema del database. `docs/db-schema.md` è fermo ad aprile 2026           |
| `docs/deploy/verifica-schema.sql`                            | Per controllare lo schema di produzione (risultato atteso: nessuna riga)         |
| `spots/PROGRESS-V2.md`                                       | Prima di lavorare in `spots/`: cronologia degli spot video                       |
| `_INDEX.md`                                                  | Per orientarsi nella documentazione                                              |

## Comandi

```bash
npm run dev --workspace=apps/newsletter   # newsletter, anche sotto /newsletter
npm run dev --workspace=apps/website      # sito
npm run build && npm run typecheck && npm run lint && npm test   # gate prima di dichiarare finito
npm --prefix spots run studio             # Remotion Studio
npm --prefix spots run check              # test e typecheck di spots
npm run test:e2e --workspace=apps/newsletter   # Playwright
```

## Struttura

```
blacksheep/
├── apps/newsletter/   # landing, newsletter, admin, lista eventi, API, cron; basePath /newsletter
├── apps/website/      # sito single-page
├── packages/shared/   # @blacksheep/shared: BSLogo, brand.ts, design-system.css
├── spots/             # progetto Remotion separato, fuori dai workspace, non tracciato da git
├── docs/              # roadmap, stato, deploy, piani, audit
└── scripts/deploy-prod.ps1
```

## Regole del codice (ognuna verificabile)

- Ogni endpoint che legge un corpo o parametri valida con uno schema Zod (`apps/newsletter/src/lib/validations.ts`). Le API pubbliche di scrittura usano anche `rate-limit.ts` e `origin-check.ts`.
- Le API pubbliche di iscrizione e registrazione hanno un campo honeypot (`website`). Il testo dell'utente passa da `escapeHtml` (`src/lib/html.ts`) prima di finire in HTML o email.
- Il cancello dell'admin è `apps/newsletter/src/proxy.ts`: verifica la firma del JWT con `auth()`. Anche le pagine e le API admin controllano l'accesso da sole.
- Le intestazioni di sicurezza (CSP, X-Frame-Options, HSTS) stanno in `apps/newsletter/next.config.ts`; `security-headers.test.ts` le controlla.
- L'app newsletter vive sotto `/newsletter`: i link e le chiamate interne passano da `src/lib/base-path.ts`.
- Ogni componente ha stati di caricamento, errore e vuoto. Le animazioni rispettano `prefers-reduced-motion`.
- Font dei titoli: Arial Black. Corpo: stack di sistema. I colori passano dalle CSS variables di `packages/shared/design-system.css`, senza hex nei componenti.
- Contenuti del sito in italiano; codice e commenti in inglese. Commit convenzionali (`feat:`, `fix:`, `chore:`, `docs:`).
- I cron girano da `apps/newsletter/vercel.json` (`send-scheduled`, `send-followups`, `expire-pending`). Ogni modifica a un cron va provata in produzione con i log di Vercel.
- Un test nuovo per ogni comportamento nuovo, scritto e visto fallire prima del codice. I test stanno accanto al file (`*.test.ts`).

## Deploy

- Deploy manuale: `scripts/deploy-prod.ps1` dalla radice, che lancia `vercel deploy --prod --regions dub1`. Il flag `--regions` è necessario: `regions` in `vercel.json` da solo non è stato rispettato.
- Le migrazioni SQL non partono con il deploy: si incollano a mano nell'editor di Supabase (`docs/deploy/migrazioni-prod.sql`). Le variabili d'ambiente di produzione stanno solo nel progetto Vercel; `.vercelignore` esclude i `.env` dal build.
- `master` è il ramo principale e contiene tutto. Un push lì non pubblica niente (`git.deploymentEnabled` nei due `vercel.json`): il sito si pubblica a mano, vedi `docs/DEPLOY-PENDING.md`.
- Sul sito, `apps/website/vercel.json` riscrive `/newsletter` verso il dominio della newsletter.

## Dove puoi lavorare

Qui agisci senza chiedere. Un passo che si può annullare procede; uno che non si può annullare sta nell'elenco sotto.

- `C:/Users/lorenzo.algeri/Documents/ClaudeCodeDevKitTools/projects/blacksheep` (progetto, ramo `feat/blacksheep-list`)

## Fermati e chiedi prima di

- fare commit, push, merge o deploy: si fanno su richiesta;
- eseguire una migrazione o una query di scrittura su Supabase di produzione, o toccare i cron;
- mandare una newsletter o una notifica push, anche di prova, a iscritti veri;
- cancellare file o cartelle, aggiungere dipendenze, cambiare lo schema;
- toccare `.env*`, `vercel.json`, la configurazione di NextAuth;
- aprire un worktree o cambiare ramo: il progetto ha due worktree collegati in `../blacksheep-wt/`.

## Sicurezza

- Segreti solo in `.env.local` (fuori da git, modello in `.env.example`) e nelle variabili di Vercel; mai in documenti o in `NEXT_PUBLIC_*`. Il pre-commit esegue gitleaks.
- Dati degli iscritti mai in documenti, log di chat o fixture: solo valori inventati.

## Indice della documentazione

Prima di esplorare il progetto leggi `_INDEX.md` nella radice: mappa verificata di tutti i file `.md` (cosa c'e', dove sta, cosa e' superato, da dove partire). Quando la documentazione cambia molto, rigenerarlo con la skill `obsidian-docs-map`.
