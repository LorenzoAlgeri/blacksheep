"use client";

import { useState } from "react";
import { AsyncButton, type AsyncState } from "@/components/firma/AsyncButton";
import { Banner, SkeletonRows } from "@/components/firma/Banner";
import { EmptyState } from "@/components/firma/EmptyState";
import { HoldToConfirm } from "@/components/firma/HoldToConfirm";
import { FirmaIcon, type FirmaIconName } from "@/components/firma/icons";
import { RollingNumber } from "@/components/firma/RollingNumber";
import { ScrambleText } from "@/components/firma/ScrambleText";
import { SlidingTabs } from "@/components/firma/SlidingTabs";
import { StatusBadge, type BadgeStatus } from "@/components/firma/StatusBadge";
import { StatusIsland } from "@/components/firma/StatusIsland";
import { jobStore } from "@/components/firma/job-store";
import { useToast } from "@/components/firma/toast";
import { DoorSeal } from "@/components/firma/scanner/DoorSeal";
import { ReadyChecklist } from "@/components/firma/scanner/ReadyChecklist";
import { SyncChip } from "@/components/firma/scanner/SyncChip";
import { PaperPlane } from "@/components/firma/scanner/PaperPlane";
import { basePath } from "@/lib/base-path";

const ICONS: FirmaIconName[] = [
  "check",
  "check-double",
  "clock",
  "cross",
  "ban",
  "send",
  "calendar",
  "archive",
  "draft",
  "alert",
  "info",
  "cloud-sync",
  "cloud-off",
  "queue",
  "ticket",
  "door",
  "camera",
  "list",
  "bell",
  "search",
  "filter",
  "undo",
  "close",
  "sheep",
];
const STATUSES: BadgeStatus[] = [
  "confirmed",
  "pending",
  "blocked",
  "expired",
  "draft",
  "published",
  "archived",
  "scheduled",
  "sent",
];

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="flex flex-col gap-4 border-t border-bs-cream/10 pt-6">
      <h2 className="font-[family-name:var(--font-brand)] text-sm tracking-[0.2em] text-bs-cream/60">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function FirmaShowcaseClient() {
  const toast = useToast();
  const [tab, setTab] = useState("confirmed");
  const [count, setCount] = useState(2670);
  const [state, setState] = useState<AsyncState>("idle");
  const [seal, setSeal] = useState<{ status: "ok" | "already" | "unknown" | "invalid"; n: number }>(
    {
      status: "ok",
      n: 1,
    },
  );
  const [pending, setPending] = useState(3);
  const [plane, setPlane] = useState<string | null>(null);

  return (
    <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10 text-bs-cream">
      <StatusIsland basePath={basePath} />
      <PaperPlane playKey={plane} />
      <header>
        <p className="font-body text-xs text-bs-cream/50">Solo sviluppo · dati finti</p>
        <h1 className="font-[family-name:var(--font-brand)] text-2xl tracking-wider">
          FIRMA DI PRODOTTO
        </h1>
      </header>

      <Section id="tabs" title="B3 · F4 — SCHEDE E NUMERI CHE ROTOLANO">
        <SlidingTabs
          id="demo"
          label="Stato iscritti"
          active={tab}
          onChange={setTab}
          items={[
            { key: "confirmed", label: "Confermati", count },
            { key: "pending", label: "Pending", count: 115 },
            { key: "blocked", label: "Bloccati", count: 4 },
            { key: "expired", label: "Scaduti", count: 31 },
          ]}
        />
        <div className="flex items-center gap-3 font-body text-sm">
          <span className="text-3xl font-[family-name:var(--font-brand)]">
            <RollingNumber value={count} />
          </span>
          <button
            type="button"
            className="rounded-full border border-bs-cream/30 px-3 py-1"
            onClick={() => setCount((c) => c + 1)}
          >
            +1
          </button>
          <button
            type="button"
            className="rounded-full border border-bs-cream/30 px-3 py-1"
            onClick={() => setCount((c) => c - 7)}
          >
            −7
          </button>
        </div>
      </Section>

      <Section id="badges" title="B6 · G1 — BADGE E ICONE">
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
        </div>
        <div className="grid grid-cols-8 gap-3 text-bs-cream/80 sm:grid-cols-12">
          {ICONS.map((n) => (
            <span key={n} title={n} className="grid place-items-center">
              <FirmaIcon name={n} size={22} />
            </span>
          ))}
        </div>
      </Section>

      <Section id="buttons" title="B1 · B2 — TOAST E BOTTONE A TRE STATI">
        <div className="flex flex-wrap items-center gap-3">
          <AsyncButton
            state={state}
            labels={{ idle: "ISCRIVITI", pending: "ISCRIZIONE IN CORSO...", done: "CI SEI" }}
            className="rounded-full bg-bs-cream px-5 py-3 font-[family-name:var(--font-brand)] text-sm text-bs-navy"
            onClick={() => {
              setState("pending");
              setTimeout(() => setState("done"), 1200);
              setTimeout(() => setState("idle"), 3200);
            }}
          />
          <button
            type="button"
            className="rounded-full border border-bs-cream/30 px-4 py-2 font-body text-sm"
            onClick={() => toast.show({ message: "Impostazioni salvate.", tone: "success" })}
          >
            Toast di successo
          </button>
          <button
            type="button"
            className="rounded-full border border-bs-cream/30 px-4 py-2 font-body text-sm"
            onClick={() =>
              toast.show({
                message: "Iscritto bloccato.",
                action: { label: "Annulla", onAction: () => toast.show({ message: "Sbloccato." }) },
              })
            }
          >
            Toast con Annulla
          </button>
        </div>
      </Section>

      <Section id="hold" title="F2 · F3 — TIENI PREMUTO PER INVIARE, AEREO DI CARTA">
        <HoldToConfirm
          label="INVIA NEWSLETTER"
          holdLabel="Tieni premuto per inviare a 2.670 iscritti"
          confirmTitle="Inviare a tutti?"
          confirmText="Demo: nessuna email parte da questa pagina."
          onConfirm={() => {
            setPlane(`demo-${Date.now()}`);
            jobStore.start({ id: "demo-send", label: "Invio newsletter", detail: "demo" });
            setTimeout(
              () => jobStore.finish("demo-send", { status: "done", detail: "2.670/2.670" }),
              2500,
            );
            toast.show({ message: "Demo: inviata a 2.670/2.670 iscritti.", tone: "success" });
          }}
          className="w-full rounded bg-bs-cream py-3.5 font-[family-name:var(--font-brand)] text-sm tracking-[0.15em] text-bs-black"
        />
      </Section>

      <Section id="door" title="F5 · B11 · F12 — PORTA: SIGILLO, CODA, CHECKLIST">
        <div className="flex flex-wrap gap-2">
          {(["ok", "already", "unknown", "invalid"] as const).map((s) => (
            <button
              key={s}
              type="button"
              className="rounded-full border border-bs-cream/30 px-3 py-1 font-body text-xs"
              onClick={() => setSeal((v) => ({ status: s, n: v.n + 1 }))}
            >
              {s}
            </button>
          ))}
          <button
            type="button"
            className="rounded-full border border-bs-cream/30 px-3 py-1 font-body text-xs"
            onClick={() => setPending((p) => (p > 0 ? 0 : 3))}
          >
            coda {pending > 0 ? "→ vuota" : "→ 3"}
          </button>
        </div>
        <div
          data-outcome={seal.status}
          className="firma-door relative overflow-hidden rounded-lg border border-bs-green bg-bs-green/20 px-4 py-5 text-center"
        >
          <DoorSeal status={seal.status} scanKey={seal.n} />
          <p className="font-[family-name:var(--font-brand)] text-2xl tracking-wider">
            {seal.status === "ok"
              ? "ENTRA"
              : seal.status === "already"
                ? "GIÀ ENTRATO"
                : seal.status === "unknown"
                  ? "NON È IN LISTA"
                  : "CODICE NON VALIDO"}
          </p>
        </div>
        <p className="flex items-center gap-2 font-body text-xs text-bs-cream/50">
          <RollingNumber value={143} /> in lista · <RollingNumber value={88} /> entrati
          <SyncChip pending={pending} />
        </p>
        <ReadyChecklist
          checks={[
            { key: "list", label: "Lista scaricata", done: true },
            { key: "camera", label: "Fotocamera attiva", done: true },
            { key: "offline", label: "Lista salvata sul telefono", done: true },
            { key: "queue", label: "Coda vuota", done: pending === 0 },
          ]}
        />
        <Banner tone="error" icon="cloud-off" action={{ label: "Riprova", onClick: () => {} }}>
          Lista non aggiornata: sto usando quella salvata sul telefono.
        </Banner>
      </Section>

      <Section id="text" title="F7 — CI SEI CHE SI DECODIFICA">
        <ScrambleText
          key={seal.n}
          as="p"
          text="CI SEI"
          className="font-[family-name:var(--font-brand)] text-5xl tracking-wider"
        />
      </Section>

      <Section id="empty" title="B7 · B8 · G3 · G4 — CARICAMENTO E STATI VUOTI">
        <SkeletonRows rows={3} label="Caricamento demo" />
        <div className="grid gap-4 sm:grid-cols-2">
          <EmptyState
            index="00"
            title="PROSSIMA USCITA"
            description="Nessuna serata in lista per ora. Tocca la pecora."
            illustration="sleeping-sheep"
          />
          <EmptyState
            title="Nessun evento"
            description="Crea la prima serata: la lista si apre da qui."
            illustration="calendar"
            action={{ label: "Crea il primo evento", onClick: () => {} }}
          />
        </div>
      </Section>
    </main>
  );
}
