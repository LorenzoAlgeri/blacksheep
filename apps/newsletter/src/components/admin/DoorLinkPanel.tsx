"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { basePath } from "@/lib/base-path";
import { formatEventDate } from "@/lib/dates";

/** Creates the link to send to whoever is at the door. */

type DoorLink = { url: string; expiresAt: string };

const noSubscription = () => () => {};

export function DoorLinkPanel({ eventId }: { eventId: string }) {
  const timeId = useId();
  const urlId = useId();
  const [endTime, setEndTime] = useState("05:00");
  const [link, setLink] = useState<DoorLink | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const canShare = useSyncExternalStore(
    noSubscription,
    () => typeof navigator.share === "function",
    () => false,
  );

  async function create() {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const res = await fetch(`${basePath}/api/admin/events/${eventId}/door-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endTime }),
      });
      const body = (await res.json().catch(() => null)) as (DoorLink & { error?: string }) | null;
      if (res.ok && body?.url) setLink(body);
      else if (res.status === 401)
        setError("Accesso scaduto: ricarica la pagina e accedi di nuovo.");
      else setError(body?.error ?? "Non riesco a creare il link. Riprova.");
    } catch {
      setError("Non riesco a creare il link: controlla la rete e riprova.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError("Copia non riuscita: tieni premuto sul link e copialo a mano.");
    }
  }

  const buttonClass =
    "min-h-[44px] rounded-md border border-bs-cream/30 px-4 font-[family-name:var(--font-brand)] text-xs uppercase tracking-[0.15em] text-bs-cream transition-colors hover:border-bs-cream/60 disabled:opacity-50";

  return (
    <section
      aria-label="Accesso per chi sta alla porta"
      className="mt-6 max-w-xl rounded-lg border border-bs-cream/15 px-4 py-4"
    >
      <h2 className="font-[family-name:var(--font-brand)] text-sm tracking-wider text-bs-cream">
        CHI STA ALLA PORTA
      </h2>
      <p className="mt-1 font-body text-xs leading-relaxed text-bs-cream/60">
        Manda questo link a chi controlla gli ingressi: apre solo lo scanner di questa serata, senza
        password. Si vedono i nomi, non le email. Scade 12 ore dopo la fine della serata.
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={timeId} className="mb-1 block font-body text-xs text-bs-cream/60">
            Fine serata
          </label>
          <input
            id={timeId}
            type="time"
            value={endTime}
            onChange={(e) => {
              setEndTime(e.target.value);
              // The link on screen was made for the previous time.
              setLink(null);
              setError(null);
            }}
            className="min-h-[44px] rounded-md border border-bs-cream/20 bg-transparent px-3 font-body text-sm text-bs-cream [color-scheme:dark] focus:border-bs-cream/50 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => void create()}
          disabled={busy || !endTime}
          className={buttonClass}
        >
          {busy ? "Un attimo…" : "Crea il link"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-3 font-body text-xs text-amber-300">
          {error}
        </p>
      )}

      {link && (
        <div className="mt-4">
          <label htmlFor={urlId} className="mb-1 block font-body text-xs text-bs-cream/60">
            Link per la porta
          </label>
          <input
            id={urlId}
            type="text"
            readOnly
            value={link.url}
            onFocus={(e) => e.target.select()}
            className="min-h-[44px] w-full rounded-md border border-bs-cream/20 bg-transparent px-3 font-body text-xs text-bs-cream focus:border-bs-cream/50 focus:outline-none"
          />
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" onClick={() => void copy(link.url)} className={buttonClass}>
              {copied ? "Copiato" : "Copia"}
            </button>
            {canShare && (
              <button
                type="button"
                // Closing the share sheet without choosing rejects: not an error.
                onClick={() => void navigator.share({ url: link.url }).catch(() => {})}
                className={buttonClass}
              >
                Condividi
              </button>
            )}
          </div>
          <p role="status" className="mt-3 font-body text-xs leading-relaxed text-bs-cream/60">
            Funziona fino al {formatEventDate(link.expiresAt)}. Chi lo riceve può girarlo ad altri:
            per spegnerlo prima, archivia la serata.
          </p>
        </div>
      )}
    </section>
  );
}
