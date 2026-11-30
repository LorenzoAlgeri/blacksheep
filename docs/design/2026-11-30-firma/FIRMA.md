# BLACK SHEEP — Firma di prodotto

> **Stato:** proposta del 2026-11-30, non approvata. Nessuna riga di codice è stata scritta.
> **Perché esiste:** Lorenzo vuole che anche BLACK SHEEP abbia una firma riconoscibile: interazioni curate e animazioni con carattere, prese da schermate reali di Pixlpin, non il minimo funzionale. Metodo: skill `pixlpin-firma`.
> **Vincolo del progetto:** `CLAUDE.md` vieta lavoro fuori da `docs/ROADMAP.md`. Questo file è materiale per il Parcheggio: niente parte finché Lorenzo non lo promuove.
> **Fonti lette:** `_INDEX.md`, `CLAUDE.md`, `docs/STATO.md`, `docs/ROADMAP.md`, `spots/FLUSSI-UTENTE.md`, `docs/plans/2026-04-09-website-design.md`, `apps/newsletter/docs/design/2026-05-05-track-b-v2-design.md`, `packages/shared/design-system.css`, `apps/newsletter/src/lib/motion-tokens.ts`, i token `--bs-*` di `globals.css`, l'elenco delle pagine e dei componenti di `apps/newsletter`. `graphify-out/` non esiste.

## Come leggere le tabelle

- **Dove nel tool** nomina schermate e componenti che esistono oggi. Quando un elemento dipende da una fase non ancora costruita lo dice: «(Fase 2)», «(Fase 3)».
- **[sito]** indica `apps/website`: il suo design è in bozza dal 2026-04-09 e non si sa se sia pubblicato. Quelle righe partono solo dopo l'approvazione del design del sito.
- **Riferimento Pixlpin:** il 2026-11-30 ogni link rispondeva e la sua descrizione pubblica è stata letta. Nessuna schermata è stata vista a occhio: gli screenshot del browser integrato andavano in timeout. Dove il riferimento dà solo l'aspetto e non il movimento, la riga lo dice. Si prende la logica del movimento, mai lo stile: colori dalle variabili di `packages/shared/design-system.css`, titoli in Arial Black, corpo nello stack di sistema.

## I momenti del prodotto (passo 1 della skill)

| Superficie | Momenti che esistono oggi |
|---|---|
| Landing pubblica (`/newsletter`) | intro mascotte, entrata dell'hero, form di iscrizione, «Scorri», lista eventi con `EventCard`, sei dialog di registrazione (`CI SEI`, `UN'ULTIMA COSA`, `CONFERMA L'EMAIL`, `ISCRIVITI E ENTRA IN LISTA`, `SEI GIÀ DENTRO`, genere) |
| Dopo l'email | `/confirm` (`SEI DEI NOSTRI` / `GIÀ CON NOI`) con `CompleteProfile`, `/events/[slug]/registered`, `/pass/[token]`, `/unsubscribe`, `PushOptIn`, `not-found.tsx`, `error.tsx` |
| Admin | login, iscritti a quattro schede (Confermati, Pending, Bloccati, Scaduti) con selezione sui pending, eventi, registrazioni con spunta manuale, anteprima evento, scanner alla porta (`ENTRA` / `GIÀ ENTRATO` / `NON È IN LISTA` / `CODICE NON VALIDO`, coda offline, contatore «entrati»), compose (`INVIA NEWSLETTER`, `INVIA TEST NEWSLETTER`, `PROGRAMMA`, template), storico, impostazioni |
| Fuori dal browser | email (conferma, pass, newsletter), spot Remotion in `spots/` |
| Solo in roadmap | ricerca e filtri (Fase 2), lista d'attesa (Fase 2), countdown e posti residui (Fase 3), galleria foto (Fase 5) |

## Livello 1 — Base

Migliora il lavoro di tutti i giorni, soprattutto dell'admin e della porta.

| # | Elemento | Dove nel tool | Riferimento Pixlpin |
|---|---|---|---|
| B1 | **Toast unico, con Annulla solo dove l'azione si annulla davvero.** Pila in basso, esce scorrendo verso il basso, `aria-live="polite"`. L'invio di email non ha Annulla. | Esiti oggi scritti come `<p>` o testo: `sender.result` in compose, «Salvato!» in impostazioni, solleciti ai pending, salva template, export | https://pixlpin.com/d/dismissible-toasts · https://pixlpin.com/d/animated-toast-notification-stack-interaction |
| B2 | **Bottone a tre stati** (pronto → in corso → fatto) a larghezza fissa: il testo si trasforma sul posto, niente salti di layout. | `ISCRIVITI` (`ISCRIZIONE IN CORSO...` → `CI SEI`), `CONTINUA`, `Reinvia email`, `INVIA TEST NEWSLETTER`, `Salva` | https://pixlpin.com/d/interactive-submit-button-state-animation · https://pixlpin.com/d/text-morphing-micro-interactions |
| B3 | **Indicatore che scivola tra le schede**, lo stesso componente in due punti. | `AdminNav` (Iscritti, Eventi, Invia, Impostazioni) e schede di `SubscriberTable` | https://pixlpin.com/d/shared-layout-animation-tab-navigation · https://pixlpin.com/d/moving-nav-pill |
| B4 | **Selezione multipla con barra azioni** che compare con il numero dei selezionati; «seleziona tutti» mostra l'anteprima al passaggio. | Scheda Pending: checkbox e «Invia ai selezionati (N)» | https://pixlpin.com/d/data-table-hover-preview-and-selection-interaction · https://pixlpin.com/d/hierarchical-bulk-checkbox-hover-preview-interaction |
| B5 | **Riga che esce animata** invece di sparire: si stacca e scivola fuori. | Iscritto bloccato o eliminato (`SubscriberTable`), evento eliminato (`EventsTable`) | https://pixlpin.com/d/a-row-drops-out |
| B6 | **Badge di stato unico** con icona: un solo componente per iscritto, campagna ed evento. | Iscritto: confermato / pending / bloccato / scaduto; evento: bozza / pubblicato / archiviato (oggi `EventStatusBadge`); newsletter: programmata / inviata | https://pixlpin.com/d/animated-status-badge-micro-interactions · https://pixlpin.com/d/workflow-status-tag-badges-dark-mode |
| B7 | **Caricamento a righe sfumate** al posto di «Caricamento...»: le righe vere entrano con dissolvenza dal blur. | Fallback di `SubscriberTable`, `RegistrationsTable`, storico newsletter | https://pixlpin.com/d/blur-fade-image-loading-micro-interaction |
| B8 | **Stato vuoto con un'azione**, nella stessa struttura del pubblico (`00 / prossima uscita`). | Admin: nessun evento («Crea il primo evento»), scheda iscritti vuota, storico vuoto | https://pixlpin.com/d/saas-empty-state-card-transitions |
| B9 | **Selettore di data e ora** che si apre dal campo senza saltare. | `BrandedDateTimePicker` (nuovo evento, programma invio) | https://pixlpin.com/d/smooth-dark-date-and-time-picker · https://pixlpin.com/d/interactive-date-and-time-picker-ux |
| B10 | **Errore sul campo che vibra una volta**, i dati restano. Il recupero dei dati è il task già aperto in roadmap; la vibrazione è l'aggiunta. | Dialog evento (`EventRegistrationFlow`), email ripetuta diversa, telefono non valido | https://pixlpin.com/d/animated-otp-verification-code-flow |
| B11 | **Stato della coda offline** che passa da «N in coda» a «Sincronizzato». | `DoorScanner`, riga di stato in testa (oggi il testo «N da sincronizzare») | https://pixlpin.com/d/interactive-data-sync-toast-alert-states · https://pixlpin.com/d/account-sync-status-micro-interaction |
| B12 | **Pagina 404 e di errore con il marchio**, con un'uscita chiara verso la landing. | `not-found.tsx`, `error.tsx` | https://pixlpin.com/d/minimalist-animated-404-error-page |
| B13 | **Filtri a chip** con menu a tendina: il filtro attivo resta visibile come chip e si toglie con la X. | Filtro per stato di `RegistrationsTable`; più avanti i filtri pubblico della Fase 2 | https://pixlpin.com/d/deployments-table-filter-interaction · https://pixlpin.com/d/status-labels-popover-menu |
| B14 | **Banner di stato** con un'azione, al posto del testo colorato. | `listError` dello scanner, avviso «Feature non abilitata» in dashboard | https://pixlpin.com/d/branch-and-chat-status-notification-banners |
| B15 | **Completa il profilo in un passo**: telefono e Instagram si confermano uno alla volta, il resto non si muove. Riferimento per la struttura: il flusso «Completing a profile» di Luma. | `CompleteProfile` su `/confirm` | https://pixlpin.com/apps/luma-tus3?tab=flows |
| B16 | **Ricerca a pillola con menu dei risultati** (Fase 2). | Iscritti, quando arriva la search bar del piano di segmentazione | https://pixlpin.com/d/highlight-search |

## Livello 2 — Firma

I momenti di carattere. Ognuno dura poco, succede una volta, e non rallenta chi lavora.

| # | Elemento | Dove nel tool | Riferimento Pixlpin |
|---|---|---|---|
| F1 | **Il logo si disegna al primo ingresso**: tratto crema, poi riempimento; una volta per sessione. Solo admin: la landing ha già la mascotte, con tempi firmati da Lorenzo. | `admin/login` e primo arrivo in dashboard (`BSLogo`, due path SVG) | https://pixlpin.com/d/draw-svg-page-transition-effect · https://pixlpin.com/d/glowing-ribbon-logo-animation-reveal |
| F2 | **«Tieni premuto per inviare»** sull'invio a tutti: il bottone si riempie di burgundy mentre lo tieni premuto (1,2 s di pressione: è un tempo dell'utente, non un'animazione); se lasci prima, torna indietro. Da tastiera si tiene premuto Spazio o Invio; chi usa un lettore di schermo ha un dialog di conferma. | `INVIA NEWSLETTER` con destinatari «tutti» (circa 2.670 persone, non annullabile) | https://pixlpin.com/d/hold-to-confirm-delete-interaction |
| F3 | **Aereo di carta a invio riuscito**: l'anteprima si piega e vola via, poi il toast con il numero dei destinatari. | Compose, dopo la risposta positiva dell'invio | https://pixlpin.com/d/paper-plane-email-send |
| F4 | **Numeri che rotolano** quando cambiano, senza contare da zero all'apertura. | Destinatari in compose, contatori delle schede iscritti, «N in lista · N entrati» dello scanner | https://pixlpin.com/d/numberflow-animated-number-component · https://pixlpin.com/d/slot-text-animation-library |
| F5 | **Sigillo alla porta**: su `ENTRA` compare un sigillo con bordo smerlato e spunta, che si posa in 200 ms; vibrazione diversa per ogni esito. Non ritarda mai lo scan successivo. I riferimenti danno l'aspetto (sigillo, bordo da francobollo); il movimento del timbro che si posa non ha un riferimento su Pixlpin senza account. | `DoorScanner`: `ENTRA`, `GIÀ ENTRATO`, `NON È IN LISTA` | https://pixlpin.com/d/holographic-3d-glass-verified-badge-animation · https://pixlpin.com/d/stamp-style-cards |
| F6 | **Il pass come biglietto**: carta con bordo perforato che si inclina al tocco o al cursore, riflesso oro (`--bs-gold`). | `/pass/[token]`, anteprima del pass in `RegistrationSuccessDialog` | https://pixlpin.com/d/holographic-ticket · https://pixlpin.com/d/interactive-travel-ticket-cards-with-halftone-shaders |
| F7 | **«CI SEI» che si decodifica**: le lettere girano e si fermano sul titolo, in Arial Black, una volta. | `RegistrationSuccessDialog`, `SuccessMessage`, `/events/[slug]/registered` (`CI SEI` / `GIÀ DENTRO`) | https://pixlpin.com/d/scrambly-text-animation-effect |
| F8 | **Festa alla conferma**: una pioggia breve di piccole pecore nei colori del brand, una volta per conferma. | `/confirm` con `SEI DEI NOSTRI` (non su `GIÀ CON NOI`) | https://pixlpin.com/d/country-selection-confetti-animation |
| F9 | **Isola di stato per i lavori lunghi**: una pillola in alto che resta mentre lavori altrove e si espande al tocco. | Invio newsletter in corso, export XLSX, coda dello scanner da sincronizzare | https://pixlpin.com/d/dynamic-island-live-activities-ui-motion · https://pixlpin.com/d/agentic-status-toast-stack |
| F10 | **Favicon vivo** solo mentre un lavoro è in corso, fermo il resto del tempo. | Scheda del browser durante invio newsletter o coda offline non vuota | https://pixlpin.com/d/animated-browser-tab-favicon-micro-interaction |
| F11 | **«Stasera» in diretta**: il lunedì sera l'admin mostra una pillola «STASERA · 143 dentro» che si apre sulla lista. | Header admin nella sera dell'evento, letta da `event_attendance` | https://pixlpin.com/d/interactive-live-session-pill-and-modal-animation |
| F12 | **Checklist «Pronti per la porta»**: una pillola che si apre in una lista e si spunta da sola: lista scaricata, fotocamera ok, modalità offline ok, coda vuota. | Apertura di `/admin/events/[id]/scan`; aiuta anche la prova sul campo della roadmap | https://pixlpin.com/d/interactive-onboarding-checklist-widget |
| F13 | **Spunta manuale reversibile**: «Segna entrato» diventa «Entrato · Annulla»; chi è entrato scende in fondo alla lista. | `RegistrationsTable`, spunta manuale delle presenze | https://pixlpin.com/d/reversible-mark-as-done-button-interaction · https://pixlpin.com/d/done-sinks-away |
| F14 | **Dalla card al dialog senza strappo**: il blocco data dell'`EventCard` diventa l'intestazione del dialog (View Transitions native). | `EventCard` → dialog `ENTRA IN LISTA` | https://pixlpin.com/d/interactive-view-transition-demo-in-editorial-blog |
| F15 | **Disiscrizione che si dissolve**: la riga con l'email si sbriciola in particelle, poi il messaggio e il link per tornare. | `/unsubscribe` | https://pixlpin.com/d/particle-text-deletion |
| F16 | **Campanella che prende il badge** quando le notifiche vengono attivate. | `PushOptIn` | https://pixlpin.com/d/notification-badge-appearance-micro-interaction · https://pixlpin.com/d/interactive-notification-bell-counter |
| F17 | **Dal «CI SEI» al QR**: i dettagli della serata si dissolvono e lasciano il QR del pass, una volta all'apertura; il QR è leggibile prima che l'effetto finisca. | `RegistrationSuccessDialog` → pass, `/pass/[token]` (mai sullo schermo dello scanner) | https://pixlpin.com/d/thanos-snap-ticket · https://pixlpin.com/d/interactive-voxel-tree-qr-code-generator |
| F18 | **[sito] Passaggio tra sezioni con sfumatura** navy → nero, al posto del taglio netto. | `apps/website`, cambi di sfondo tra le sette sezioni | https://pixlpin.com/d/gradient-blur-section-transition |
| F19 | **Lista d'attesa con chi c'è già** (Fase 2): avatar che si sovrappongono e numero che sale quando entri in attesa. | `EventCard` e dialog quando la capienza è esaurita (oggi «lista piena») | https://pixlpin.com/d/animated-social-proof-waitlist-micro-interaction |
| F20 | **Posti residui e countdown** (Fase 3): cifre che rotolano, mai un timer che lampeggia. | Pagina evento ed `EventCard` nel drop | https://pixlpin.com/d/slot-text-animation-library · https://pixlpin.com/d/wix-studio-two-feature-countdown-carousel-teaser |
| F21 | **Galleria della serata** (Fase 5): card che si deformano come vetro mentre scorri. | Galleria per chi ha fatto check-in; [sito] sezione Gallery | https://pixlpin.com/d/glass-distortion-mobile-event-carousel · https://pixlpin.com/d/3d-curved-horizontal-poster-ticker-carousel |

## Livello 3 — Grafica

| # | Elemento | Dove nel tool | Riferimento Pixlpin |
|---|---|---|---|
| G1 | **Un set unico di icone a tratto** per gli esiti e gli stati, al posto delle icone generiche di oggi (`Send`, `Clock`, `X`). | Scanner, badge B6, toast B1, email | https://pixlpin.com/d/minimal-dark-status-and-progress-icon-set · https://pixlpin.com/d/keyline-icon-set-grid-reveal |
| G2 | **Adesivi del brand** con bordo bianco fustellato: pecora, «EVERY MONDAY», «SEI IN LISTA». | Pass, stories Instagram, festa F8 | https://pixlpin.com/d/custom-icon-badges · https://pixlpin.com/d/vega-brand-evolution-animated-stickers |
| G3 | **Illustrazioni a tratto** crema su navy con un solo colore di accento (burgundy) e grana coerente con il rumore dell'hero. | Stati vuoti B8, 404 B12, `/unsubscribe` | https://pixlpin.com/d/linedash-illustration-style · https://pixlpin.com/d/grainy-silhouette-study-of-cat-at-window |
| G4 | **La pecora che dorme** nello stato vuoto e si sveglia al tocco. Non è la mascotte persistente scartata nel Track B v2: compare solo dove non c'è altro da vedere. | `00 / prossima uscita`, 404 | https://pixlpin.com/d/interactive-sleeping-mascot-micro-interaction · https://pixlpin.com/d/animated-organic-mascot-logo-concept |
| G5 | **Animazione del logo come sigla**, riusata in F1 e in apertura degli spot. | `BSLogo`, `spots/` | https://pixlpin.com/d/spond-interactive-wordmark-sports-logo-animation · https://pixlpin.com/d/geometric-logo-grid-construction-animation |
| G6 | **Ritmo degli spot**: tipografia cinetica veloce, tagli a tempo; il racconto dell'«offline» vale per lo scanner. | `spots/` (tutorial e due spot da 30 s) | https://pixlpin.com/d/super-bowl-lxi-halftime-show-teaser · https://pixlpin.com/d/lumo-offline-tap-payment-launch-video |
| G7 | **[sito] Vetrina di una serata**: nero pieno, tipografia grande, un solo colore forte. | `apps/website` (hero, prossimo evento) | https://pixlpin.com/d/nike-after-dark-tour · https://pixlpin.com/d/partiful |

## Componenti unici (passo 4 della skill)

Un elemento che compare in più punti è un solo componente, identico ovunque:

- **Toast** (B1): compose, impostazioni, solleciti, export, scanner. Sostituisce tutti i messaggi di esito sparsi.
- **Badge di stato** (B6) e **icone** (G1): iscritti, campagne, eventi, scanner.
- **Bottone a tre stati** (B2): pubblico e admin.
- **Indicatore delle schede** (B3): nav admin e schede iscritti.
- **Numero che rotola** (F4): compose, schede, scanner.
- **Isola di stato** (F9) e **favicon vivo** (F10) leggono lo stesso stato «lavoro in corso».
- **Stato vuoto** (B8 con G3 e G4): stessa struttura per pubblico e admin.

## Regole di movimento

Le regole della skill valgono, adattate ai token che il progetto ha già (`globals.css` e `src/lib/motion-tokens.ts`). Non si creano token nuovi senza una decisione di Lorenzo.

- **Curva:** `--bs-ease-out`, che è già `cubic-bezier(0.16, 1, 0.3, 1)`, la curva della skill. [Certo]
- **Durate:** la skill chiede 120 / 180 / 220 / 280 ms; il progetto ha 100 / 200 / 300 / 600 / 1200 ms. Proposta: pressione e passaggio con `--bs-duration-instant` (100), schede, spunte, menu e barre con `--bs-duration-quick` (200), riga che esce con `--bs-duration-base` (300). `slow` e `cinematic` solo per i momenti di firma.
- **Momenti di firma:** 500-900 ms, una volta sola: il logo una volta per sessione, la festa una volta per conferma, l'aereo una volta per invio.
- **Movimento ridotto:** con `prefers-reduced-motion` resta solo il cambio di stato. Niente blocca l'input.
- **Loop:** la skill vieta i loop tranne gli indicatori di avanzamento veri. Il progetto ne ha due già approvati: il respiro del CTA (`cta-breathe`, infinito) e il chevron di «Scorri». Questo file non li tocca; la scelta resta a Lorenzo.
- **Rimbalzo:** esiste `--bs-ease-spring` (piccolo overshoot). La skill vuole una curva sola: usarlo solo per il «pop» del badge (F16), oppure toglierlo. Da decidere.
- **Scanner:** l'esito compare entro 100 ms; nessuna animazione ritarda la lettura del QR successivo. La vibrazione usa `navigator.vibrate` dove esiste (non su Safari iOS).
- **Email:** nessun movimento affidabile nei client email. La firma nelle email è statica (G1, G2, il biglietto del pass).
- **Spot:** `prefers-reduced-motion` non si applica ai video; valgono le regole della skill `regia-reel`.
- **Librerie:** prima CSS e View Transitions native. GSAP c'è già nel progetto (`LandingMotion`, sito). `motion` è la libreria approvata dalla skill, ma `CLAUDE.md` chiede di fermarsi prima di aggiungere dipendenze: va chiesta nel piano e nella PR, oppure si resta su GSAP.
- **Accessibilità:** elementi veri, nomi accessibili, `aria-live` per gli esiti, Esc chiude e riporta il fuoco, tutto usabile da tastiera (F2 compreso).

## Cose già decise nel progetto, da non riaprire senza Lorenzo

- L'intro della mascotte (3,33 s) e i tempi dell'entrata dell'hero (0,8 / 1,9 / 2,4 / 2,7 s) sono approvati: questo file non li cambia.
- Scartati nel Track B v2: hover con ingrandimento su `EventCard`, header con blur, mascotte persistente. Il design del sito esclude cursore personalizzato e particelle. G4 è una mascotte solo negli stati vuoti: va confermata come eccezione.

## Ordine di consegna a ondate

1. **Ondata 1 — Base sulle schermate dei task aperti in roadmap:** B10 nel dialog evento (insieme al task «form che riappare vuoto»), B11 e B14 nello scanner (insieme alla prova sul campo con due telefoni), B2 e B1 nei punti che quei task toccano. Poi il resto della base admin: B3, B4, B5, B6, B7, B8, B9, B12, B13, B15. G1 e G3 entrano qui, perché B1, B6, B8 e B12 li usano. Unica eccezione di firma nell'ondata: F5, se la prova sul campo dello scanner si fa con il sigillo già al suo posto.
2. **Ondata 2 — Firma:** prima i momenti di dominio (F5 se non è già fatto, F2, F3, F6, F7, F8, F12, F17), poi gli altri (F1, F4, F9, F10, F11, F13, F14, F15, F16).
3. **Ondata 3 — Grafica:** G2, G4, G5, G6 (G1 e G3 sono già nell'ondata 1).
4. **Ondata 4 — Quando arriva la fase:** B16 e F19 con la Fase 2; F20 con la Fase 3; F21 con la Fase 5. Le righe [sito] (F18, G7 e la parte sito di F21) dopo l'approvazione del design del sito.

Se il codice lo scrive un'altra sessione, le si passa questo file con l'ordine sopra e le decisioni di Lorenzo riportate parola per parola.

## Decisioni aperte per Lorenzo

1. Promuovere la firma dal Parcheggio a una fase, e da quale ondata partire.
2. Durate: token del progetto (proposta sopra) o valori della skill.
3. Loop esistenti (respiro del CTA, chevron di «Scorri»): restano o si fermano dopo un ciclo.
4. Libreria: `motion` (nuova dipendenza) o solo GSAP e CSS.
5. G4, la pecora che dorme: eccezione accettata o no.
6. F2: durata della pressione (1,2 s proposta) e se vale anche per `PROGRAMMA`.

## Sezioni di Pixlpin aperte il 2026-11-30

- **UI Elements (36 su 41):** buttons, toggles-switches, checkboxes-radios, sliders-steppers, segmented-tabs, text-fields-forms, search-bars, dropdowns-selects, date-time-pickers, cards, lists-tables, carousels-galleries, navigation-bars, tab-bars-docks, menus-command-bars, modals-dialogs, sheets-drawers, tooltips-popovers, toasts-notifications, banners-alerts, badges-chips, avatars, loaders-spinners, progress-steps, skeletons, charts-graphs, widgets, empty-states, coach-marks, text-effects, cursor-hover-effects, scroll-effects, page-transitions, backgrounds-shaders, animated-icons, footers. Non aperte: color-pickers, file-upload, sidebars, accordions, other (nessun momento di blacksheep le richiede).
- **Limite del sito:** senza account ogni categoria mostra circa 40 schede (80 in Motion), poi chiede il login. Le categorie grandi (cursor-hover-effects ha oltre 270 schede) sono state viste solo in parte.
- **Motion:** ui-elements, app-animations, site-interactions, launch-films, logo-animation, brand-animation.
- **Graphic:** logos, brand-identity, icon-sets, illustration.
- **Ads:** teaser.
- **Sites:** events, portfolio.
- **Apps:** business-saas, lifestyle, pagina di Luma (`https://pixlpin.com/apps/luma-tus3?tab=flows`: senza account si vedono solo i flussi «Onboarding» e «Completing a profile»; utile come struttura per `CompleteProfile`).
