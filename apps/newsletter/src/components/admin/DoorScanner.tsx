"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { basePath } from "@/lib/base-path";
import { buildGuestIndex, matchScan, type GuestEntry, type ScanResult } from "@/lib/checkin-scan";
import { createQrDetector } from "@/lib/qr-reader";
import { createScanGate } from "@/lib/scan-gate";
import {
  dropSyncedScans,
  enqueueScan,
  summarizeQueue,
  type QueuedScan,
  type ScanVerdict,
} from "@/lib/scan-queue";
import { Banner } from "@/components/firma/Banner";
import { RollingNumber } from "@/components/firma/RollingNumber";
import { jobStore } from "@/components/firma/job-store";
import { FirmaIcon } from "@/components/firma/icons";
import { DoorSeal } from "@/components/firma/scanner/DoorSeal";
import { SyncChip } from "@/components/firma/scanner/SyncChip";
import { ReadyChecklist } from "@/components/firma/scanner/ReadyChecklist";
import { vibrateFor } from "@/components/firma/scanner/door-feedback";

/**
 * The door app.
 *
 * Built for the worst network in the building: the guest list is downloaded
 * once and kept on the device, every scan is decided locally, and the entries
 * queue up until the phone finds signal again. Nothing here waits on a request
 * before telling the person at the door whether to let the guest in.
 *
 * The QR reader picks itself per browser (see lib/qr-reader): native on Android,
 * bundled decoder on iPhone. The manual field stays anyway — at 2am, with a
 * cracked screen or a denied permission, a code typed by hand beats an app that
 * cannot help.
 */

type Props = {
  eventId: string;
  eventTitle: string;
};

type ScanFeedback = {
  status: ScanResult["status"];
  name: string | null;
  attendedAt: string | null;
};

const storageKey = (eventId: string, kind: "list" | "queue" | "in") => `bs.door.${eventId}.${kind}`;

/** Where a scan came from: the camera repeats itself, a typed code is deliberate. */
type ScanSource = "camera" | "manual";

/**
 * A camera re-read of a pass that was let in this recently is the same moment
 * seen again, not a second person: it must not turn the green screen amber.
 */
const SAME_PASS_GRACE_MS = 3000;

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // A full or disabled storage must not stop the door: the shift continues
    // in memory, the queue just does not survive a reload.
  }
}

const FEEDBACK_COPY: Record<ScanResult["status"], { label: string; tone: string }> = {
  ok: { label: "ENTRA", tone: "bg-bs-green/20 border-bs-green text-bs-cream" },
  already: { label: "GIÀ ENTRATO", tone: "bg-bs-gold/20 border-bs-gold text-bs-cream" },
  unknown: { label: "NON È IN LISTA", tone: "bg-bs-burgundy/25 border-bs-burgundy text-bs-cream" },
  invalid: {
    label: "CODICE NON VALIDO",
    tone: "bg-bs-burgundy/25 border-bs-burgundy text-bs-cream",
  },
};

/**
 * The card the door reads while the guest is standing there: who this pass
 * belongs to, and whether the face in front matches the history.
 *
 * It sits below the camera rather than over it on purpose. A modal would have
 * to be dismissed between every guest, one extra tap per person in a queue;
 * here the next scan simply replaces the card, and the X is there for when the
 * door wants the screen clean.
 */
function GuestCard({ guest, onClose }: { guest: GuestEntry; onClose: () => void }) {
  const history: string[] = [];
  if (guest.registrationsCount !== null) {
    history.push(
      guest.registrationsCount === 1
        ? "In lista 1 volta"
        : `In lista ${guest.registrationsCount} volte`,
    );
  }
  if (guest.attendanceCount !== null) {
    history.push(guest.attendanceCount === 1 ? "1 ingresso" : `${guest.attendanceCount} ingressi`);
  }

  return (
    <div className="firma-guest relative rounded-lg border border-bs-cream/20 bg-bs-black px-4 py-4 pr-12">
      <button
        type="button"
        onClick={onClose}
        aria-label="Chiudi la scheda"
        className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-md text-xl leading-none text-bs-cream/50 hover:text-bs-cream"
      >
        &times;
      </button>
      <p className="font-[family-name:var(--font-brand)] text-lg tracking-wide text-bs-cream">
        {guest.name ?? "Senza nome"}
      </p>
      {guest.email ? (
        <p className="mt-1 break-all font-body text-xs text-bs-cream/55">{guest.email}</p>
      ) : null}
      {history.length > 0 ? (
        <p className="mt-2 font-body text-xs text-bs-cream/40">{history.join(" · ")}</p>
      ) : null}
    </div>
  );
}

export function DoorScanner({ eventId, eventTitle }: Props) {
  const manualFieldId = useId();

  const [guests, setGuests] = useState<GuestEntry[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [scannedNow, setScannedNow] = useState<Set<string>>(() => new Set());
  const [queue, setQueue] = useState<QueuedScan[]>([]);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  // The person behind the scan. Kept separate from `feedback` because the door
  // can dismiss the card (X) while the ENTRA/GIA' ENTRATO verdict stays up.
  const [guestCard, setGuestCard] = useState<GuestEntry | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  // Firma: the camera is live (F12 checklist) and a counter that re-keys the seal per scan (F5).
  const [cameraReady, setCameraReady] = useState(false);
  const [scanCount, setScanCount] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const syncingRef = useRef(false);
  // The camera loop outlives any single render, so what it decides on lives in
  // refs: handleScan stays the same function and the camera is not restarted.
  const gateRef = useRef(createScanGate());
  const scannedRef = useRef<Set<string>>(new Set());
  const lastOkRef = useRef<{ id: string; at: number } | null>(null);
  // True while the last code read by the camera was "not on the list".
  const unlistedInViewRef = useRef(false);

  const index = useMemo(() => buildGuestIndex(guests), [guests]);
  const indexRef = useRef(index);
  const { pending } = summarizeQueue(queue);

  useEffect(() => {
    indexRef.current = index;
    // "Not on the list" is only as good as the list. The gate would keep holding
    // a code that stays in view, so when the list changes let it be judged again.
    // Only that verdict: a pass already let in must not be read a second time.
    if (unlistedInViewRef.current) {
      unlistedInViewRef.current = false;
      gateRef.current.release();
    }
  }, [index]);

  // --- device state -------------------------------------------------------
  useEffect(() => {
    setGuests(readStored<GuestEntry[]>(storageKey(eventId, "list"), []));
    setQueue(readStored<QueuedScan[]>(storageKey(eventId, "queue"), []));
    const inside = new Set(readStored<string[]>(storageKey(eventId, "in"), []));
    scannedRef.current = inside;
    setScannedNow(new Set(inside));
  }, [eventId]);

  const refreshList = useCallback(async () => {
    try {
      const res = await fetch(`${basePath}/api/admin/events/${eventId}/guestlist`);
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as { guests: GuestEntry[] };
      setGuests(json.guests);
      writeStored(storageKey(eventId, "list"), json.guests);
      setListError(null);
    } catch {
      // Offline with a list already on the device is the normal case at 1am.
      setListError("Lista non aggiornata: sto usando quella salvata sul telefono.");
    }
  }, [eventId]);

  useEffect(() => {
    void refreshList();
  }, [refreshList]);

  // --- outbox -------------------------------------------------------------
  const syncQueue = useCallback(
    async (current: QueuedScan[]) => {
      if (current.length === 0 || syncingRef.current) return;
      syncingRef.current = true;
      try {
        const res = await fetch(`${basePath}/api/admin/events/${eventId}/checkin`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scans: current }),
        });
        if (!res.ok) return;
        const json = (await res.json()) as { results: ScanVerdict[] };
        setQueue((queued) => {
          const next = dropSyncedScans(queued, json.results ?? []);
          writeStored(storageKey(eventId, "queue"), next);
          return next;
        });
      } catch {
        // Still offline: the queue stays put and the next scan retries.
      } finally {
        syncingRef.current = false;
      }
    },
    [eventId],
  );

  useEffect(() => {
    if (queue.length === 0) return;
    void syncQueue(queue);
  }, [queue, syncQueue]);

  useEffect(() => {
    const onOnline = () => void syncQueue(queue);
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [queue, syncQueue]);

  // --- scanning -----------------------------------------------------------
  const handleScan = useCallback(
    (raw: string, source: ScanSource) => {
      const result = matchScan(raw, indexRef.current, scannedRef.current);
      if (source === "camera") unlistedInViewRef.current = result.status === "unknown";

      if (
        source === "camera" &&
        result.status === "already" &&
        lastOkRef.current?.id === result.guest.registrationId &&
        Date.now() - lastOkRef.current.at < SAME_PASS_GRACE_MS
      ) {
        return;
      }

      if (result.status === "ok") {
        // Before any setState: the next frame can be read before React re-renders.
        scannedRef.current.add(result.guest.registrationId);
        lastOkRef.current = { id: result.guest.registrationId, at: Date.now() };
      }

      // F5: feel the verdict; the seal below is pure CSS and never waits.
      vibrateFor(result.status);
      setScanCount((n) => n + 1);
      setFeedback({
        status: result.status,
        name: result.guest?.name ?? null,
        attendedAt: result.status === "already" ? (result.attendedAt ?? null) : null,
      });
      // Shown for "already" too: a second scan of the same pass is exactly when
      // the door needs to look the person up, not less.
      setGuestCard(result.guest ?? null);

      if (result.status !== "ok") return;

      const scannedAt = new Date().toISOString();
      // State only feeds the "entrati" counter; the decision reads scannedRef.
      const inside = new Set(scannedRef.current);
      writeStored(storageKey(eventId, "in"), [...inside]);
      setScannedNow(inside);
      setQueue((current) => {
        const next = enqueueScan(current, { token: result.guest.token, scannedAt });
        writeStored(storageKey(eventId, "queue"), next);
        return next;
      });
    },
    [eventId],
  );

  useEffect(() => {
    let stream: MediaStream | null = null;
    let frame = 0;
    let stopped = false;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Fotocamera non disponibile: digita il codice qui sotto.");
        return;
      }

      // The reader picks itself: native on Android, bundled decoder on iPhone.
      const detector = await createQrDetector();

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (stopped) {
          // The screen closed while the permission prompt was open: the cleanup
          // already ran with no stream to stop, so this one is ours to release.
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        if (!stopped) setCameraReady(true);

        const tick = async () => {
          if (stopped || !videoRef.current) return;
          const value = await detector.detect(videoRef.current);
          if (stopped) return;
          if (value && gateRef.current.accept(value, Date.now())) handleScan(value, "camera");
          frame = requestAnimationFrame(() => void tick());
        };
        frame = requestAnimationFrame(() => void tick());
      } catch {
        // Permission denied, camera busy, or a page served over plain HTTP —
        // Safari refuses the camera outside HTTPS.
        setCameraError(
          "Fotocamera non disponibile: controlla i permessi del browser, oppure digita il codice qui sotto.",
        );
      }
    }

    void start();

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [handleScan]);

  const insideCount = scannedNow.size;
  const feedbackCopy = feedback ? FEEDBACK_COPY[feedback.status] : null;

  // F9/F10: the offline queue is "work in progress" for the status island and the favicon.
  useEffect(() => {
    if (pending > 0) {
      jobStore.start({
        id: `door-queue-${eventId}`,
        label: "Scanner",
        detail: `${pending} da sincronizzare`,
      });
    } else if (jobStore.getSnapshot().some((j) => j.id === `door-queue-${eventId}`)) {
      jobStore.finish(`door-queue-${eventId}`, { status: "done", detail: "sincronizzato" });
    }
  }, [pending, eventId]);
  useEffect(() => () => jobStore.remove(`door-queue-${eventId}`), [eventId]);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-[family-name:var(--font-brand)] text-lg tracking-wider text-bs-cream">
          {eventTitle}
        </h1>
        <p className="flex flex-wrap items-center gap-2 font-body text-xs text-bs-cream/50">
          {/* Plain sentence for screen readers (and the tests); rolling digits for the eyes (F4). */}
          <span className="sr-only">
            {guests.length} in lista · {insideCount} entrati
          </span>
          <span aria-hidden="true" className="inline-flex items-center gap-1">
            <RollingNumber value={guests.length} /> in lista · <RollingNumber value={insideCount} />{" "}
            entrati
          </span>
          <SyncChip pending={pending} />
        </p>
      </header>

      <ReadyChecklist
        checks={[
          {
            key: "list",
            label: "Lista scaricata",
            done: guests.length > 0 && !listError,
            hint: "Tocca «Aggiorna la lista» con la rete attiva.",
          },
          {
            key: "camera",
            label: "Fotocamera attiva",
            done: cameraReady && !cameraError,
            hint: "Consenti la fotocamera, oppure usa il campo del codice.",
          },
          {
            key: "offline",
            label: "Lista salvata sul telefono",
            done: guests.length > 0,
            hint: "Serve per lavorare senza segnale.",
          },
          {
            key: "queue",
            label: "Coda vuota",
            done: pending === 0,
            hint: "Gli ingressi partono appena c'è rete.",
          },
        ]}
      />

      {listError && (
        <Banner
          tone="error"
          icon="cloud-off"
          action={{ label: "Riprova", onClick: () => void refreshList() }}
        >
          {listError}
        </Banner>
      )}

      <div className="relative overflow-hidden rounded-lg border border-bs-cream/15 bg-black/40">
        <video ref={videoRef} muted playsInline className="h-56 w-full object-cover" />
        {cameraError && (
          <p className="absolute inset-0 flex items-center justify-center p-4 text-center font-body text-xs text-bs-cream/60">
            {cameraError}
          </p>
        )}
      </div>

      <div
        role="status"
        aria-live="assertive"
        data-outcome={feedback?.status ?? "idle"}
        className={`firma-door relative overflow-hidden rounded-lg border px-4 py-5 text-center transition-colors ${
          feedbackCopy ? feedbackCopy.tone : "border-bs-cream/10 text-bs-cream/40"
        }`}
      >
        <DoorSeal status={feedback?.status ?? null} scanKey={scanCount} />
        {!feedback && <FirmaIcon name="door" size={20} className="mx-auto mb-1 opacity-60" />}
        <p className="font-[family-name:var(--font-brand)] text-2xl tracking-wider">
          {feedbackCopy ? feedbackCopy.label : "PRONTO"}
        </p>
        {/* The name used to be repeated here. It now lives in the card below,
            which shows it bigger and next to the email and the history — two
            copies of the same name, one above the other, was just noise. */}
        {feedback?.attendedAt && (
          <p className="mt-1 font-body text-xs opacity-70">
            Entrato alle{" "}
            {new Date(feedback.attendedAt).toLocaleTimeString("it-IT", {
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "Europe/Rome",
            })}
          </p>
        )}
      </div>

      {guestCard ? <GuestCard guest={guestCard} onClose={() => setGuestCard(null)} /> : null}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!manualCode.trim()) return;
          handleScan(manualCode, "manual");
          setManualCode("");
        }}
      >
        <label htmlFor={manualFieldId} className="sr-only">
          Codice del pass
        </label>
        <input
          id={manualFieldId}
          type="text"
          autoComplete="off"
          placeholder="Codice del pass"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          className="min-h-[44px] flex-1 rounded-md border border-bs-cream/20 bg-transparent px-3 font-body text-sm text-bs-cream placeholder:text-bs-cream/30 focus:border-bs-cream/50 focus:outline-none"
        />
        <button
          type="submit"
          className="min-h-[44px] rounded-md bg-bs-cream px-4 font-[family-name:var(--font-brand)] text-xs uppercase tracking-[0.15em] text-bs-black"
        >
          Controlla
        </button>
      </form>

      <button
        type="button"
        onClick={() => void refreshList()}
        className="self-start font-body text-xs text-bs-cream/40 underline hover:text-bs-cream/70"
      >
        Aggiorna la lista
      </button>
    </div>
  );
}
