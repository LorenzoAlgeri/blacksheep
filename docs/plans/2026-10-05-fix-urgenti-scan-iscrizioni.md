# Fix urgenti: doppio scan, vicolo cieco del form, cron newsletter — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development (consigliato) oppure superpowers:executing-plans. TDD obbligatorio: niente codice di produzione senza un test che prima fallisce.

**Stato (2026-10-05): SOLO PIANO. Nessuna riga di codice è stata ancora modificata.** Il lavoro si è fermato per limite d'uso dopo la diagnosi e la lettura dei file.

**Goal:** chiudere i difetti che la diagnosi del 2026-10-05 ha provato nel codice, prima della prossima serata.

**Architecture:** correzioni piccole e locali, ciascuna con il proprio test. Nessuna nuova infrastruttura, nessuna migrazione DB. Il deploy resta a mano (vedi memoria `project_blacksheep_deploy_reality`): questo piano NON deploya.

**Tech Stack:** Next.js 16 (leggi `node_modules/next/dist/docs/` prima di toccare `Script`/`headers`, vedi `apps/newsletter/AGENTS.md`), React 19, Vitest + Testing Library (jsdom), Supabase via PostgREST, Resend 6.10.

**Spec:** esito della diagnosi (workflow `wf_aeaf54b8-c5c`), riassunto in "Evidenze" qui sotto. Dato reale: 247 su 2.668 iscritti confermati hanno `gender` e `phone` vuoti (query di Lorenzo, 2026-10-05).

## Global Constraints

- TypeScript strict; commenti e codice in inglese, copy utente in italiano.
- Colori solo via CSS variables (nessuna modifica UI di stile in questo piano).
- Prima di dichiarare finito: `npm run build && npx tsc --noEmit && npm run lint` e `npx vitest run` in `apps/newsletter` (da root: `npm ci` è già stato lanciato; `node_modules` non c'era).
- Conventional commits. Non committare `.env*`. **Non committare senza che Lorenzo lo chieda.**
- Verifica visiva/sul campo obbligatoria per Lorenzo (memoria `feedback_visual_verification`): i test provano la logica, non la resa su un telefono vero.
- Prima di iniziare registrare la baseline: `npx tsc --noEmit`, `npx vitest run`, `npm run lint`. Annotare i fallimenti già presenti (probabile: `checkin-scan.test.ts` ha un fixture `GuestEntry` senza `email`, `registrationsCount`, `attendanceCount`).

## Evidenze (file:righe, riletti)

- Scanner: `DoorScanner.tsx:253-259` loop rAF senza cooldown; `:215-219` `setScannedNow` crea un Set nuovo → `:226` `handleScan` cambia → `:276` l'effetto camera riparte → la prima lettura dopo il riavvio dà "already" (`checkin-scan.ts:63-65`) e `:203-210` sostituisce il verde.
- Form: `useEventRegistration.ts:185-204` (`submitGender`) gestisce solo `registered` e `already_registered`; il server (`register/route.ts:156-181`) salva il genere e risponde `phone_required` → "Risposta non riconosciuta.".
- Cron: `cron/send-scheduled/route.ts:61-64` legge i confermati senza `fetchAllRows` → tetto 1000 righe su 2.668.
- Header: `next.config.ts:31` `camera=()` vieta la fotocamera anche alla stessa origine.

## Review Focus

- Scanner: stesso QR tenuto fermo 10+ frame; QR che esce e rientra; due pass diversi di seguito; smontaggio durante `getUserMedia`; campo manuale (resta immediato).
- Form: vecchio iscritto senza genere né telefono; con solo il telefono mancante; errore di rete durante `submitGender`.
- Cron: esattamente 1000 iscritti (il confine di pagina); 0 iscritti; errore alla seconda pagina.

---

### Task 1: Scanner — gate per token, handleScan stabile

**Files:**

- Create: `apps/newsletter/src/lib/scan-gate.ts`, `apps/newsletter/src/lib/scan-gate.test.ts`
- Modify: `apps/newsletter/src/components/admin/DoorScanner.tsx` (righe 118-276)
- Modify: `apps/newsletter/src/components/admin/DoorScanner.test.tsx` (righe 169 e 231: la regex `/entra/i` combacia anche con "GIÀ ENTRATO"; usare `getByText("ENTRA")`, match esatto)
- Modify: `apps/newsletter/src/lib/checkin-scan.test.ts` (completare il fixture `GuestEntry`)

**Interfaces:**

- Produces: `createScanGate(releaseGapMs?: number): { accept(key: string, now: number): boolean }`

- [ ] **Step 1: test del gate (fallisce: file inesistente)**

```ts
import { describe, expect, it } from "vitest";
import { createScanGate } from "./scan-gate";

describe("createScanGate", () => {
  it("accepts the first sighting and holds the same key while it stays in view", () => {
    const gate = createScanGate(1500);
    expect(gate.accept("qr-a", 0)).toBe(true);
    expect(gate.accept("qr-a", 16)).toBe(false);
    expect(gate.accept("qr-a", 1400)).toBe(false); // each sighting extends the hold
    expect(gate.accept("qr-a", 2800)).toBe(false);
  });

  it("lets the same key through again once it has been out of view for the release gap", () => {
    const gate = createScanGate(1500);
    expect(gate.accept("qr-a", 0)).toBe(true);
    expect(gate.accept("qr-a", 1500)).toBe(true);
  });

  it("never delays a different key", () => {
    const gate = createScanGate(1500);
    expect(gate.accept("qr-a", 0)).toBe(true);
    expect(gate.accept("qr-b", 10)).toBe(true);
  });
});
```

- [ ] **Step 2: eseguire e vedere il fallimento** — `npx vitest run src/lib/scan-gate.test.ts` (atteso: modulo non trovato).

- [ ] **Step 3: implementazione minima**

```ts
/**
 * Debounce for the door camera.
 *
 * The detector reports the same QR on every frame for as long as it stays in
 * view. Without this, the first read lets the guest in and the next read of the
 * very same code reports "already inside" over the green screen. Each sighting
 * extends the hold, so a code held steadily in front of the lens is one scan;
 * it only counts again after it has been out of view for `releaseGapMs`.
 */
export function createScanGate(releaseGapMs = 1500) {
  let last: { key: string; seenAt: number } | null = null;
  return {
    accept(key: string, now: number): boolean {
      const held = last !== null && last.key === key && now - last.seenAt < releaseGapMs;
      last = { key, seenAt: now };
      return !held;
    },
  };
}
```

- [ ] **Step 4: test del loop camera in `DoorScanner.test.tsx`** (oggi nessun test lo esercita: jsdom non ha `mediaDevices`). Preparazione: `vi.mock("@/lib/qr-reader")` con `createQrDetector` che restituisce un detector finto; `navigator.mediaDevices.getUserMedia` finto che ritorna `{ getTracks: () => [{ stop }] }`; `HTMLVideoElement.prototype.play` finto; `requestAnimationFrame` sostituito da una coda manuale con un helper `runFrames(n)` dentro `act`; `Date.now` controllato con `vi.spyOn`. Casi:
  1. detector che restituisce sempre l'URL di un pass in lista per 10 frame → compare `ENTRA` (match esatto), mai `GIÀ ENTRATO`; `getUserMedia` chiamato 1 sola volta; un solo POST di sync.
  2. detector `null` per 5 s di tempo finto, poi di nuovo lo stesso pass → `GIÀ ENTRATO` (anti-passback legittimo).
  3. due pass diversi di seguito → il secondo mostra `ENTRA`.
  4. smontaggio mentre `getUserMedia` è ancora pendente → `stop()` chiamato sulle tracce (oggi `:247` fa `return` e lo stream resta acceso).
     Il test esistente "blocks the second scan of the same pass" (campo manuale, `:172-181`) deve restare verde: il gate vale solo per la camera.

- [ ] **Step 5: eseguire; i casi 1 e 4 devono fallire** per il motivo giusto (flip a "GIÀ ENTRATO"; stream non fermato).

- [ ] **Step 6: modificare `DoorScanner.tsx`**
  - `const gateRef = useRef(createScanGate())`, `const scannedRef = useRef<Set<string>>(new Set())`, `const indexRef = useRef(index)`, `const lastOkRef = useRef<{ id: string; at: number } | null>(null)`.
  - Sincronizzare `indexRef.current = index` in un `useEffect([index])`; riempire `scannedRef` dove oggi si legge `storageKey(eventId, "in")` (`:139`).
  - `handleScan(raw, source: "camera" | "manual")` con deps `[eventId]`: decide su `scannedRef.current` e `indexRef.current`; aggiunge l'id a `scannedRef.current` **prima** di qualsiasi setState, poi `setScannedNow(new Set(scannedRef.current))` (serve solo al contatore).
  - Regola "non declassare": se `source === "camera"`, `result.status === "already"` e `lastOkRef.current?.id === result.guest.registrationId` e `Date.now() - lastOkRef.current.at < 3000` → `return` senza toccare feedback né scheda. Su `ok` impostare `lastOkRef`.
  - Nel tick: `const value = await detector.detect(video); if (stopped) return; if (value && gateRef.current.accept(value, Date.now())) handleScan(value, "camera");`
  - Dopo `getUserMedia`: `if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }`.
  - Il form manuale chiama `handleScan(manualCode, "manual")`.
  - L'effetto camera ora dipende solo da `[handleScan]`, che è stabile: la camera non riparte più a ogni ingresso.

- [ ] **Step 7: eseguire tutta la suite di `apps/newsletter`** e confermare verde; poi `tsc`, `lint`.

**Rischio dichiarato:** due persone con lo stesso pass tenuto in vista senza interruzione per più di 3 s sono indistinguibili da un solo scan. Il controllo che resta è la scheda alla porta (nome ed email).

### Task 2: Form evento — `phone_required` dopo la scelta del genere

**Files:**

- Modify: `apps/newsletter/src/hooks/useEventRegistration.ts` (switch di `submitGender`, righe 185-204)
- Test: `apps/newsletter/src/hooks/useEventRegistration.test.ts` (vicino alla riga 330, dove c'è già il caso gender)

- [ ] **Step 1: test che fallisce**

```ts
it("submitGender() moves to phone_required when the server then asks for a number", async () => {
  mockFetch
    .mockResolvedValueOnce(makeResponse({ status: "gender_required" }))
    .mockResolvedValueOnce(makeResponse({ status: "phone_required" }));

  const { result } = renderHook(() => useEventRegistration("evt-1"));
  await act(async () => {
    await result.current.register("a@b.it", "a@b.it");
  });
  await act(async () => {
    await result.current.submitGender("female");
  });

  expect(result.current.state.kind).toBe("phone_required");
});
```

(adattare `Gender` ai valori reali di `@/lib/validations`; riusare `makeResponse` e `mockFetch` già nel file.)

- [ ] **Step 2: eseguire** → atteso: stato `error` con "Risposta non riconosciuta.".

- [ ] **Step 3: implementazione.** In `submitGender`, prima del `default`:

```ts
          case "phone_required":
            // The server saved the gender and now needs a number. Same state the
            // first call lands in, so the phone dialog takes over.
            setState({ kind: "phone_required", email, emailConfirmation });
            break;
```

- [ ] **Step 4: eseguire.** Poi controllare in `EventRegistrationFlow.test.tsx` se serve un test di flusso gender → telefono → registrato.

**Da verificare dall'implementatore:** `EventRegistrationFlow.tsx:133-145` smonta il dialog quando lo stato è `submitting`/`error` e il form riappare vuoto. Valutare se tenere il dialog montato in `error` per non far riscrivere i dati (modifica UI: serve il parere di Lorenzo).

### Task 3: Cron newsletter programmate — leggere TUTTI i confermati

**Files:**

- Modify: `apps/newsletter/src/app/api/cron/send-scheduled/route.ts:61-65`
- Test: `apps/newsletter/src/app/api/cron/send-scheduled/route.test.ts` (creare se manca; modello: i test di `admin/send/route.ts`)

- [ ] **Step 1: test che fallisce.** Mock di `getSupabase` che serve 1000 righe alla prima `.range(0, 999)` e 182 alla seconda. Asserire che il payload dei destinatari ne contenga 1182 e che `recipient_count` valga 1182. Caso confine: 1000 esatti → una seconda pagina vuota, totale 1000. Caso errore alla seconda pagina → nessuna campagna creata.

- [ ] **Step 2: implementazione**, sul modello di `admin/send/route.ts:122-124`:

```ts
import { fetchAllRows } from "@/lib/fetch-all-rows";
// ...
const { data: subscribers, error: subscribersError } = await fetchAllRows<{ token: string }>(
  (from, to) =>
    supabase
      .from("subscribers")
      .select("token")
      .eq("status", "confirmed")
      .order("id", { ascending: true }) // stable order: range() without it can repeat or skip rows
      .range(from, to),
);
if (subscribersError) {
  console.error("[CRON] Subscribers fetch error:", subscribersError.message);
  continue;
}
if (subscribers.length === 0) continue;
```

Nota: `fetchAllRows` non ordina; aggiungere `.order("id")` anche nel chiamante di `admin/send` è un follow-up (la diagnosi ha segnalato la paginazione senza ORDER BY).

**Fuori scope, da decidere:** il claim `sent = true` avviene PRIMA di leggere gli iscritti (`:52-59`): se un passo successivo fallisce, la newsletter resta "sent" e non riparte. Rimedio possibile: rilasciare il claim nei rami `continue`. Rimandato, con trigger: "se compare una newsletter programmata segnata sent senza campagna".

### Task 4: Header — la fotocamera è permessa alla stessa origine

**Files:**

- Modify: `apps/newsletter/next.config.ts:31` (`"camera=()"` → `"camera=(self)"`; aggiornare il commento sopra: l'app ora usa la camera nello scanner)
- Modify: `apps/newsletter/src/lib/security-headers.test.ts:44-57` (oggi impone `camera=()`)

- [ ] Test prima: asserire `camera=(self)` e che `microphone=()` resti vietato; deve fallire; poi cambiare la riga. Leggere prima in `node_modules/next/dist/docs/` come `headers()` interagisce con `basePath`.
- Perché: Chrome/Edge/Samsung/WebView Android applicano `camera=()` e rifiutano `getUserMedia`; Safari iOS lo ignora, quindi il difetto è latente e invisibile su iPhone.

### Task 5: Email — retry in linea e pass nell'email di conferma (DA VERIFICARE PRIMA)

Non ho ancora letto `register-and-subscribe/route.ts`, `lib/resend.ts` né i tipi dell'SDK Resend 6.10 installato. Prima di scrivere codice l'implementatore deve:

1. Leggere quei file e `node_modules/resend/dist/*.d.ts`: la forma di `error` (esiste `statusCode`?).
2. Creare `src/lib/send-with-retry.ts` con firma `sendWithRetry(send: () => Promise<{ error: { statusCode?: number | null; name?: string } | null }>, opts?: { delaysMs?: number[] })`: 2 ritentativi (300 e 900 ms) solo su 429, 5xx o errore di rete; mai su 4xx di validazione. Test con timer finti: 429 poi ok → 2 chiamate; 422 → 1 sola chiamata; sempre 500 → 3 chiamate e ritorna l'errore.
3. Usarlo in `register/route.ts:233`, nel ramo "confirmed" di `register-and-subscribe` (`:209-228`) e in `confirm/route.ts:98`.
4. `confirm/route.ts:98-110`: l'email "Sei in lista" non riceve `passUrl`. La registrazione appena creata ha un `id`: usare `.select("id").single()` come in `register/route.ts:201-214` e passare `passUrl: buildPassUrlForEmail(siteUrl, subscriber.token, event.slug)`.
5. Rispondere con `emailSent: boolean` solo se la UI di conferma può mostrare "Non siamo riusciti a spedirti l'email: scarica il pass qui" (il link è già nella schermata). Testi in italiano da concordare con Lorenzo.

### Task 6: Piccoli, a basso rischio

- `NoSubscriberDialog.tsx:261`: `href="/privacy"` senza `basePath` porta a un 404; `SubscribeForm.tsx:362` usa `/newsletter/privacy`. Usare `${basePath}/privacy` con `basePath` da `@/lib/base-path`. Test prima.
- `next.config.ts`: redirect di `/` verso `/newsletter` con `basePath: false` (oggi `https://newsletter.blacksheep-community.com/` dà 404, misurato 5/5). Test sulla config.
- `apps/newsletter/vercel.json`: aggiungere `"regions": ["dub1"]` (le funzioni girano a Washington, il DB è in Irlanda: +0,1-0,5 s per query). **Prima Lorenzo conferma la regione del DB in Supabase → Project Settings → General**, e verificare nella doc Vercel che `dub1` sia valido sul piano in uso.

## Decisioni che spettano a Lorenzo (non implementare senza risposta)

1. Il bottone della newsletter (`register-from-email`) non manda alcuna email e `registered/page.tsx:11-14` promette un promemoria: mandarla (consuma quota Resend) o correggere il testo?
2. `already_registered`: rimandare il pass via email all'indirizzo registrato (sicuro: va al proprietario) o lasciare il link? In roadmap è già aperto come "stesso bottone sulla schermata GIÀ IN LISTA".
3. Soglie del rate limiter (3/min `register-and-subscribe`, 5/min `register`): cambiarle solo se i log Vercel mostrano 429 veri.
4. Cookiebot (`layout.tsx:61-67`, `beforeInteractive`): se la richiesta resta appesa, l'app non si idrata. Nel layout non ci sono altri script di terze parti. Passare a `afterInteractive` cambia l'ordine con cui il banner blocca i cookie: da valutare con la compliance.
5. Intro di circa 7 s con il form nascosto: tocca l'estetica, serve la tua verifica visiva.

## Controlli per Lorenzo (nessun codice)

- Resend → Emails: cercare l'indirizzo di 3 persone che hanno segnalato il problema; resend.com/settings/usage per il piano (Free = 100/giorno).
- Vercel → Logs entro 1 ora da un picco (Hobby conserva 1 ora); Settings → Cron Jobs: i 3 cron rispondono 200 o 404? I path in `vercel.json` non hanno il prefisso `/newsletter`.
- Vercel → Deployments: quale SHA è live (i commit 42dace8, f70d547, 54cec03 sono successivi al deploy delle 11:07 del 20/09).
- Supabase → Project Settings → General: regione del DB.

## Roadmap

A fine lavoro, in `docs/ROADMAP.md` sezione "Trovati strada facendo": aggiungere i task 1-6, spuntare quelli chiusi nello stesso commit del codice e aggiornare la data in cima. Non ancora fatto.
