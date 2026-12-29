"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { DoorScanner, type DoorRefusal } from "@/components/admin/DoorScanner";

/**
 * The scanner, opened from a door link.
 *
 * The code sits after the "#", a part of the address that browsers keep to
 * themselves: it never reaches server logs, link previews or referrers. Whether
 * it is any good is for the API to say, on every request.
 */

const REFUSAL_COPY: Record<DoorRefusal, { title: string; body: string }> = {
  invalid: {
    title: "LINK NON VALIDO",
    body: "Il link è incompleto o sbagliato. Aprilo di nuovo dal messaggio che hai ricevuto, oppure chiedine un altro a chi te l'ha mandato.",
  },
  expired: {
    title: "LINK SCADUTO",
    body: "Il link vale solo per una serata. Se stai ancora lavorando alla porta, chiedine uno nuovo a chi te l'ha mandato.",
  },
  closed: {
    title: "SERATA CHIUSA",
    body: "Gli organizzatori hanno chiuso la serata: da qui non si registrano più ingressi.",
  },
};

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function DoorGate() {
  // null only while the server renders: it cannot see the "#" part.
  const token = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => null,
  );

  if (token === null) {
    return (
      <p role="status" className="font-body text-sm text-bs-cream/60">
        Apro la lista della serata…
      </p>
    );
  }
  // Opening a second link in the same tab changes only the "#", with no reload:
  // the key starts over with the new one.
  return <Door key={token} token={token} />;
}

function Door({ token }: { token: string }) {
  const [refusal, setRefusal] = useState<{ reason: DoorRefusal; pending: number } | null>(
    token ? null : { reason: "invalid", pending: 0 },
  );
  const onRefused = useCallback(
    (reason: DoorRefusal, pending: number) => setRefusal({ reason, pending }),
    [],
  );

  if (!refusal) {
    // Second part of the code: the night. Same night, same storage on the phone,
    // so entries left behind by an expired link go out with the next one.
    const night = token.split(".")[1] ?? "";
    return (
      <>
        <DoorScanner
          eventId={`porta-${night}`}
          eventTitle="Porta"
          doorToken={token}
          onRefused={onRefused}
        />
        <p className="mt-6 font-body text-xs leading-relaxed text-bs-cream/60">
          Tieni aperta questa pagina: lo scanner funziona anche senza segnale e gli ingressi partono
          da soli appena torna la rete.
        </p>
      </>
    );
  }

  const { title, body } = REFUSAL_COPY[refusal.reason];
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-bs-cream/15 px-5 py-6">
      <h1 className="font-[family-name:var(--font-brand)] text-xl tracking-wider text-bs-cream">
        {title}
      </h1>
      <p className="font-body text-sm leading-relaxed text-bs-cream/70">{body}</p>
      {refusal.pending > 0 && (
        <p role="alert" className="font-body text-sm leading-relaxed text-amber-300">
          {refusal.pending === 1
            ? "1 ingresso non è stato salvato ed è ancora su questo telefono."
            : `${refusal.pending} ingressi non sono stati salvati e sono ancora su questo telefono.`}{" "}
          {refusal.reason === "closed"
            ? "Avvisa chi ti ha mandato il link: quando la serata viene riaperta, ricarica questa pagina e partono da soli."
            : "Avvisa chi ti ha mandato il link: se ne apri uno nuovo qui, partono da soli."}
        </p>
      )}
    </section>
  );
}
