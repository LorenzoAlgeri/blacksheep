# Brief comune per chi implementa la firma (2026-11-30)

Questo file è il contratto per le sessioni che scrivono il codice della firma in parallelo. Ognuna ha un'area con file suoi; nessuna tocca i file delle altre.

## Dove sei

- Worktree: `C:/Users/lorenzo.algeri/Documents/ClaudeCodeDevKitTools/projects/blacksheep-wt/firma-pixlpin`, ramo `feat/firma-pixlpin`. Lavora solo qui. Mai nella cartella `projects/blacksheep` né negli altri worktree.
- App: `apps/newsletter` (Next 16, React 19, Tailwind 4, basePath `/newsletter`). Prima di scrivere codice Next leggi la parte che ti serve in `node_modules/next/dist/docs/` (questa versione è diversa da quella che conosci).
- Specifica: `docs/design/2026-11-30-firma/FIRMA.md`. Le righe della tua area sono elencate nel tuo incarico. Si copia la logica del movimento dei riferimenti Pixlpin, mai lo stile.

## Componenti condivisi già pronti (`src/components/firma/`, non modificarli: se ti serve un cambio, scrivilo nel rapporto)

- `toast.tsx`: `useToast().show({ message, tone: "info"|"success"|"error", action?: { label: "Annulla", onAction } })`. Il `ToastProvider` è già nel layout radice. «Annulla» solo dove esiste davvero un'API che annulla. L'invio di email non ha mai Annulla.
- `AsyncButton.tsx`: `<AsyncButton state="idle"|"pending"|"done" labels={{ idle, pending, done? }} className=... onClick=... />` (B2, larghezza fissa).
- `SlidingTabs.tsx`: `<SlidingTabs id label items=[{key,label,count?,href?}] active onChange variant="tabs"|"nav" controls? />` (B3, con `motion`).
- `StatusBadge.tsx`: `<StatusBadge status="confirmed|pending|blocked|expired|draft|published|archived|scheduled|sent" label? />` (B6).
- `RollingNumber.tsx`: `<RollingNumber value={n} />` (F4, non conta da zero all'apertura).
- `job-store.ts`: `jobStore.start({id,label,detail?})`, `update`, `finish(id,{status:"done"|"error",detail?})`, `remove`; `useJobs()`. Alimenta l'isola di stato (F9) e il favicon vivo (F10).
- `StatusIsland.tsx`: `<StatusIsland basePath={basePath} />` (va montata una volta nel layout admin).
- `HoldToConfirm.tsx`: tieni premuto per confermare, con alternativa a dialog (F2).
- `ScrambleText.tsx`: testo che si decodifica una volta (F7).
- `EmptyState.tsx`: `<EmptyState index? title description? illustration? action={{label, onClick|href}} />` (B8).
- `Banner.tsx`: `<Banner tone action? icon?>` (B14) e `<SkeletonRows rows label />` (B7).
- `Illustration.tsx`: `<Illustration name="sleeping-sheep|empty-list|lost|envelope-gone|calendar" />` (G3, G4).
- `icons.tsx`: `<FirmaIcon name=... size />` set unico a tratto (G1).
- `once.ts`: `claimOnce(key, "session"|"local")` per i momenti che succedono una volta; `prefersReducedMotion()`.
- `motion` (pacchetto `motion`, import da `motion/react`) è installato e approvato. GSAP c'è già. Prima CSS e View Transitions native, poi `motion`.
- CSS: le classi `firma-*` stanno in `firma.css`. I tuoi stili nuovi vanno **solo** nel file `src/components/firma/area-<tua area>.css` (già importato nel layout radice) oppure in un nuovo componente tuo dentro `src/components/firma/<tua-area>/`.

## Regole che non si discutono

- Test prima del codice per ogni comportamento nuovo, visto fallire, accanto al file (`*.test.tsx`). Vitest + Testing Library (vedi i test esistenti: jsdom non ha `showModal`, c'è il polyfill nei test del Dialog).
- I test esistenti devono restare verdi. Se un test esistente controlla un testo o una struttura che la firma cambia, aggiornalo solo se il comportamento resta lo stesso per l'utente, e dillo nel rapporto.
- Colori solo dalle variabili `--bs-*` (o classi Tailwind `bs-*`). Niente hex nei componenti. Per un canvas leggi i colori con `getComputedStyle(document.documentElement).getPropertyValue("--bs-...")`.
- Titoli in Arial Black (`font-[family-name:var(--font-brand)]`), corpo nello stack di sistema. Testi in italiano, codice e commenti in inglese.
- Curva unica `--bs-ease-out`. Durate: 100 ms pressione/passaggio, 200 ms schede/spunte/menu, 300 ms riga che esce; 500-900 ms solo per i momenti di firma, una volta sola.
- `prefers-reduced-motion`: resta solo il cambio di stato. Niente blocca l'input. Niente loop nuovi (tranne indicatori di avanzamento veri).
- Accessibilità: elementi veri, nomi accessibili, `aria-live` per gli esiti, Esc chiude e riporta il fuoco, tutto da tastiera.
- Non toccare: intro della mascotte (`MascotteIntro`, `IntroCanvas`, `LandingMotion`), tempi dell'entrata dell'hero, `.env*`, `vercel.json`, NextAuth (`src/lib/auth.ts`), cron, schema e migrazioni, `next.config.ts`, `proxy.ts`. Niente nuove dipendenze (se ti servono, fermati e scrivilo nel rapporto).
- Link e fetch interni passano da `src/lib/base-path.ts`.
- **Niente git** (niente add, commit, stash, checkout). **Niente `next build`, niente `npm run build`, niente dev server**: altre sessioni lavorano nello stesso worktree. Verifica con: `npx vitest run <i tuoi file o cartelle>` e `npx eslint <i tuoi file>` dentro `apps/newsletter`, e `npx tsc --noEmit` (guarda solo gli errori nei tuoi file: altri file possono essere a metà).
- Niente email, push o scritture su Supabase: il worktree non ha `.env` e deve restare così.

## Rapporto finale (il tuo ultimo messaggio)

1. Per ogni riga della tua area: fatto / fatto in parte / non fatto, con il file e una frase sul comportamento. Per le righe non fatte, il motivo.
2. File creati e modificati.
3. Output vero degli ultimi `vitest`, `eslint` e `tsc` sui tuoi file (copiato, non riassunto).
4. Test esistenti che hai cambiato e perché.
5. Qualsiasi cosa che il revisore deve guardare a occhio (pagina e passi per vederla).
