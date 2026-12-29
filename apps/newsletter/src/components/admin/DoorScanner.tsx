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

/** Why a door link stopped working. The same codes the /api/door routes send. */
export type DoorRefusal = "invalid" | "expired" | "closed";
const DOOR_REFUSALS: readonly string[] = ["invalid", "expired", "closed"] satisfies DoorRefusal[];

type Props = {
  /** The night. With a door link, any key that is stable for the same night. */
  eventId: string;
  eventTitle: string;
  /** Set when the scanner was opened from a door link instead of the admin. */
  doorToken?: string;
  /** The link is over: `pending` entries are still on this phone. */
  onRefused?: (reason: DoorRefusal, pending: number) => void;
};

/** What stands between the entries on this phone and the server. */
type SyncProblem = "retrying" | "session";

const RETRY_FIRST_MS = 5_000;
const RETRY_MAX_MS = 60_000;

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

function authHeader(doorToken: string | undefined): Record<string, string> {
  return doorToken ? { Authorization: `Bearer ${doorToken}` } : {};
}

const FEEDBACK_COPY: Record<ScanResult["status"], { label: string; tone: string }> = {
  ok: { label: "ENTRA", tone: "bg-bs-green/20 border-bs-green text-bs-cream" },
  already: { label: "GIÀ ENTRATO", tone: "bg-amber-500/20 border-amber-400 text-bs-cream" },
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
    <div className="relative rounded-lg border border-bs-cream/20 bg-[#0d0d0d] px-4 py-4 pr-12">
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

export function DoorScanner({ eventId, eventTitle, doorToken, onRefused }: Props) {
  const manualFieldId = useId();
  const api = doorToken ? `${basePath}/api/door` : `${basePath}/api/admin/events/${eventId}`;

  const [guests, setGuests] = useState<GuestEntry[]>([]);
  const [title, setTitle] = useState(eventTitle);
  const [listError, setListError] = useState<string | null>(null);
  const [syncProblem, setSyncProblem] = useState<SyncProblem | null>(null);
  const [failedSyncs, setFailedSyncs] = useState(0);
  const [scannedNow, setScannedNow] = useState<Set<string>>(() => new Set());
  const [queue, setQueue] = useState<QueuedScan[]>([]);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  // The person behind the scan. Kept separate from `feedback` because the door
  // can dismiss the card (X) while the ENTRA/GIA' ENTRATO verdict stays up.
  const [guestCard, setGuestCard] = useState<GuestEntry | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);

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
  const queueRef = useRef(queue);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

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

  /** Handles an answer that no retry will change. True when it was one. */
  const refused = useCallback(
    async (res: Response): Promise<boolean> => {
      if (doorToken) {
        const body = (await res.json().catch(() => null)) as { code?: string } | null;
        if (!body?.code || !DOOR_REFUSALS.includes(body.code)) return false;
        // The names go with the link. The entries stay: a new link for the same
        // night, opened on this phone, still sends them.
        writeStored(storageKey(eventId, "list"), []);
        const left = readStored<QueuedScan[]>(storageKey(eventId, "queue"), []).length;
        onRefused?.(body.code as DoorRefusal, left);
        return true;
      }
      if (res.status !== 401) return false;
      setSyncProblem("session");
      return true;
    },
    [doorToken, eventId, onRefused],
  );

  const refreshList = useCallback(async () => {
    try {
      const res = await fetch(`${api}/guestlist`, { headers: authHeader(doorToken) });
      if (!res.ok) {
        if (doorToken && (await refused(res))) return;
        throw new Error(String(res.status));
      }
      const json = (await res.json()) as { event?: { title?: string }; guests: GuestEntry[] };
      setGuests(json.guests);
      if (json.event?.title) setTitle(json.event.title);
      writeStored(storageKey(eventId, "list"), json.guests);
      setListError(null);
    } catch {
      // Offline with a list already on the device is the normal case at 1am.
      // Without one, every guest would read "NON È IN LISTA": say so.
      const saved = readStored<GuestEntry[]>(storageKey(eventId, "list"), []);
      setListError(
        saved.length > 0
          ? "Lista non aggiornata: sto usando quella salvata sul telefono."
          : "Lista non scaricata: finché manca, tutti risultano fuori lista. Controlla la rete e tocca «Aggiorna la lista».",
      );
    }
  }, [api, doorToken, eventId, refused]);

  useEffect(() => {
    void refreshList();
  }, [refreshList]);

  // --- outbox -------------------------------------------------------------
  const syncQueue = useCallback(
    async (current: QueuedScan[]) => {
      if (current.length === 0 || syncingRef.current) return;
      syncingRef.current = true;
      try {
        const res = await fetch(`${api}/checkin`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeader(doorToken) },
          body: JSON.stringify({ scans: current }),
        });
        if (!res.ok) {
          if (!(await refused(res))) setSyncProblem("retrying");
          setFailedSyncs((count) => count + 1);
          return;
        }
        setSyncProblem(null);
        setFailedSyncs(0);
        const json = (await res.json()) as { results: ScanVerdict[] };
        setQueue((queued) => {
          const next = dropSyncedScans(queued, json.results ?? []);
          writeStored(storageKey(eventId, "queue"), next);
          return next;
        });
      } catch {
        // Still offline: the queue stays put and is sent again below.
        setSyncProblem("retrying");
        setFailedSyncs((count) => count + 1);
      } finally {
        syncingRef.current = false;
      }
    },
    [api, doorToken, eventId, refused],
  );

  useEffect(() => {
    if (queue.length === 0) return;
    void syncQueue(queue);
  }, [queue, syncQueue]);

  // The last guest of the night has nobody after them to trigger another try.
  useEffect(() => {
    if (failedSyncs === 0) return;
    const delay = Math.min(RETRY_FIRST_MS * 2 ** (failedSyncs - 1), RETRY_MAX_MS);
    const timer = setTimeout(() => void syncQueue(queueRef.current), delay);
    return () => clearTimeout(timer);
  }, [failedSyncs, syncQueue]);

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

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-[family-name:var(--font-brand)] text-lg tracking-wider text-bs-cream">
          {title}
        </h1>
        <p className="font-body text-xs text-bs-cream/50">
          {guests.length} in lista · {insideCount} entrati
          {pending > 0 ? ` · ${pending} da sincronizzare` : ""}
        </p>
      </header>

      {listError && (
        <p className="font-body text-xs text-amber-300" role="alert">
          {listError}
        </p>
      )}

      {syncProblem && pending > 0 && (
        <p className="font-body text-xs text-amber-300" role="alert">
          {syncProblem === "session" ? (
            <>
              Accesso scaduto: gli ingressi restano sul telefono.{" "}
              <a
                className="underline"
                href={`${basePath}/admin/login?callbackUrl=${encodeURIComponent(
                  `${basePath}/admin/events/${eventId}/scan`,
                )}`}
              >
                Accedi di nuovo
              </a>{" "}
              per salvarli.
            </>
          ) : (
            "Ingressi non ancora inviati: riprovo da solo. Tieni aperta questa pagina."
          )}
        </p>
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
        className={`rounded-lg border px-4 py-5 text-center transition-colors ${
          feedbackCopy ? feedbackCopy.tone : "border-bs-cream/10 text-bs-cream/40"
        }`}
      >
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
          className="min-h-[44px] rounded-md bg-bs-cream px-4 font-[family-name:var(--font-brand)] text-xs uppercase tracking-[0.15em] text-[#0a0a0a]"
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
