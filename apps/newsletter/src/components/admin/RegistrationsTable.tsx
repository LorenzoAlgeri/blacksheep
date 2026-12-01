"use client";

import { useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import Link from "next/link";
import { MotionConfig, motion } from "motion/react";
import { Ticket } from "lucide-react";
import { basePath } from "@/lib/base-path";
import { calculateStats } from "@/lib/registration-stats";
import type { Registration, RegistrationStats } from "@/lib/registration-stats";
import { useToast } from "@/components/firma/toast";
import { StatusBadge } from "@/components/firma/StatusBadge";
import { EmptyState } from "@/components/firma/EmptyState";
import { RollingNumber } from "@/components/firma/RollingNumber";
import { FirmaIcon } from "@/components/firma/icons";
import { FilterMenu } from "@/components/firma/admin/FilterMenu";
import { SearchPill } from "@/components/firma/admin/SearchPill";
import { downloadExport } from "@/components/firma/admin/download-export";

export type RegistrationRow = {
  id: string;
  registered_at: string | null;
  source: string | null;
  attended: boolean;
  attended_at: string | null;
  subscriber: {
    id: string;
    email: string | null;
    name: string | null;
    status: string | null;
    gender: string | null;
  } | null;
  /** Total events this subscriber has registered for, across ALL events (all-time). */
  eventCount?: number | null;
};

type Props = {
  registrations: RegistrationRow[];
  total: number;
  page: number;
  pageSize: number;
  eventId: string;
  csvHref: string;
  xlsxHref: string;
  /**
   * Whole-event aggregate stats, computed server-side over ALL registrations.
   * When omitted, falls back to computing over the (paginated) `registrations`
   * prop — kept only for backward compatibility; callers should always pass this
   * so the stat cards reflect the full event, not the current page.
   */
  stats?: RegistrationStats;
  /** Whole-event attendance count, computed server-side. Falls back to the page. */
  attendedCount?: number;
};

/** B13: "" (all) is not an option any more: it is the chip's X. */
const STATUS_FILTERS = [
  { value: "confirmed", label: "Confermati" },
  { value: "pending", label: "In attesa" },
];

/** F13: the reorder when someone enters (one curve, 300 ms). */
const REORDER = { layout: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const } };

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function EventCountBadge({ count }: { count?: number | null }) {
  if (typeof count !== "number") return null;
  const label = `Iscrizioni a eventi totali: ${count}`;
  return (
    <span
      title={label}
      aria-label={label}
      className="inline-flex items-center gap-1 rounded-full bg-bs-cream/10 px-2 py-0.5 font-body text-[10px] text-bs-cream/70"
    >
      <Ticket size={11} aria-hidden="true" />
      {count}
    </span>
  );
}

function GenderLabel({ gender }: { gender: string | null }) {
  if (gender === "female") return <span className="text-bs-cream/80">Donna</span>;
  if (gender === "male") return <span className="text-bs-cream/60">Uomo</span>;
  return <span className="text-bs-cream/30">—</span>;
}

/** B6 — shared badge: confirmed, everything else reads as "In attesa" (as before). */
function SubscriberStatus({ status }: { status: string | null }) {
  return <StatusBadge status={status === "confirmed" ? "confirmed" : "pending"} />;
}

/** F13 — "Segna entrato" turns into "Entrato · Annulla". */
function AttendanceControl({
  attended,
  busy,
  who,
  onToggle,
}: {
  attended: boolean;
  busy: boolean;
  who: string;
  onToggle: () => void;
}) {
  if (!attended) {
    return (
      <span className="firma-attend">
        <button
          type="button"
          className="firma-attend__mark"
          onClick={onToggle}
          disabled={busy}
          aria-label={`Segna entrato ${who}`}
        >
          Segna entrato
        </button>
      </span>
    );
  }
  return (
    <span className="firma-attend">
      <span className="firma-attend__done">
        <FirmaIcon name="check" size={14} />
        <span>Entrato</span>
      </span>
      <span aria-hidden="true" className="text-bs-cream/20">
        ·
      </span>
      <button
        type="button"
        className="firma-attend__undo"
        onClick={onToggle}
        disabled={busy}
        aria-label={`Annulla ingresso di ${who}`}
      >
        Annulla
      </button>
    </span>
  );
}

export function RegistrationsTable({
  registrations,
  total,
  page,
  pageSize,
  eventId,
  csvHref,
  xlsxHref,
  stats: statsProp,
  attendedCount: attendedCountProp,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const toast = useToast();
  const currentStatus = searchParams.get("status") ?? "";
  const [searchQuery, setSearchQuery] = useState("");
  /** Optimistic attendance per subscriber id, until the refreshed props agree. */
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [busyIds, setBusyIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);

  const isAttended = (r: RegistrationRow) =>
    r.subscriber ? (overrides[r.subscriber.id] ?? r.attended) : r.attended;

  const filtered = searchQuery.trim()
    ? registrations.filter((r) => {
        const q = searchQuery.toLowerCase();
        return (
          r.subscriber?.email?.toLowerCase().includes(q) ||
          r.subscriber?.name?.toLowerCase().includes(q)
        );
      })
    : registrations;
  // F13: whoever is inside sinks to the bottom (within this page).
  const visibleRegistrations = [...filtered].sort(
    (a, b) => Number(isAttended(a)) - Number(isAttended(b)),
  );

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  // Prefer whole-event stats from the server; fall back to the page only if
  // they were not provided (keeps the component usable in isolation/tests).
  const stats = statsProp ?? calculateStats(registrations as Registration[]);
  const optimisticDelta = registrations.reduce((sum, r) => {
    if (!r.subscriber) return sum;
    const local = overrides[r.subscriber.id];
    if (local === undefined || local === r.attended) return sum;
    return sum + (local ? 1 : -1);
  }, 0);
  const attendedCount =
    attendedCountProp !== undefined
      ? attendedCountProp + optimisticDelta
      : registrations.filter(isAttended).length;

  async function handleToggleAttendance(reg: RegistrationRow) {
    const subscriberId = reg.subscriber?.id;
    if (!subscriberId || busyIds.includes(subscriberId)) return;
    const previous = isAttended(reg);
    setOverrides((o) => ({ ...o, [subscriberId]: !previous }));
    setBusyIds((ids) => [...ids, subscriberId]);
    try {
      const res = await fetch(`${basePath}/api/admin/events/${eventId}/attendance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriberId }),
      });
      if (!res.ok) throw new Error("attendance failed");
      // The API is a toggle and answers with the state it reached.
      const payload = (await res.json().catch(() => ({}))) as { attended?: unknown };
      if (typeof payload.attended === "boolean") {
        const reached = payload.attended;
        setOverrides((o) => ({ ...o, [subscriberId]: reached }));
      }
      router.refresh();
    } catch {
      setOverrides((o) => ({ ...o, [subscriberId]: previous }));
      toast.show({ message: "Presenza non salvata. Riprova.", tone: "error" });
    } finally {
      setBusyIds((ids) => ids.filter((id) => id !== subscriberId));
    }
  }

  async function handleXlsxExport(e: React.MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    if (exporting) return;
    setExporting(true);
    const result = await downloadExport({
      href: xlsxHref,
      jobId: `export-xlsx-${eventId}`,
      label: "Export Excel",
      fallbackName: "registrazioni.xlsx",
    });
    setExporting(false);
    toast.show(
      result.ok
        ? { message: "Export Excel scaricato.", tone: "success" }
        : { message: result.error, tone: "error" },
    );
  }

  function buildHref(changes: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === "") params.delete(k);
      else params.set(k, v);
    }
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }

  function handleFilterChange(value: string) {
    // Reset to page 1 whatever the filter.
    router.push(buildHref({ status: value, page: "" }));
  }

  function whoOf(reg: RegistrationRow): string {
    return reg.subscriber?.email ?? reg.subscriber?.name ?? "ospite";
  }

  return (
    <MotionConfig reducedMotion="user">
      <div>
        {/* Stats cards */}
        <div
          className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-8"
          aria-label="Statistiche registrazioni"
          aria-live="polite"
        >
          <div className="bg-bs-cream/5 rounded-lg p-4">
            <p className="font-body text-xs text-bs-cream/40 uppercase tracking-widest mb-1">
              Totale
            </p>
            <p className="font-[family-name:var(--font-brand)] text-2xl text-bs-cream">
              {stats.total}
            </p>
          </div>
          <div className="bg-bs-cream/5 rounded-lg p-4">
            <p className="font-body text-xs text-bs-cream/40 uppercase tracking-widest mb-1">
              Confermati
            </p>
            <p className="font-[family-name:var(--font-brand)] text-2xl text-bs-green">
              {stats.confirmed}
            </p>
          </div>
          <div className="bg-bs-cream/5 rounded-lg p-4 border border-bs-cream/10">
            <p className="font-body text-xs text-bs-cream/40 uppercase tracking-widest mb-1">
              Donne (omaggio)
            </p>
            <p className="font-[family-name:var(--font-brand)] text-2xl text-bs-cream">
              {stats.womenConfirmed}
            </p>
            <p className="font-body text-[10px] text-bs-cream/30 mt-0.5">{stats.women} totali</p>
          </div>
          <div className="bg-bs-cream/5 rounded-lg p-4">
            <p className="font-body text-xs text-bs-cream/40 uppercase tracking-widest mb-1">
              In attesa
            </p>
            <p className="font-[family-name:var(--font-brand)] text-2xl text-bs-cream/50">
              {stats.pending}
            </p>
          </div>
          <div className="bg-bs-cream/5 rounded-lg p-4 border border-bs-green/20">
            <p className="font-body text-xs text-bs-cream/40 uppercase tracking-widest mb-1">
              Presenti
            </p>
            <p className="font-[family-name:var(--font-brand)] text-2xl text-bs-green">
              <RollingNumber value={attendedCount} />
            </p>
          </div>
        </div>

        {/* Search box */}
        <SearchPill
          label="Cerca registrazioni"
          placeholder="Cerca per email o nome..."
          value={searchQuery}
          onChange={setSearchQuery}
          resultCount={visibleRegistrations.length}
          className="mb-4"
        />

        {/* Controls: filter + export */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <FilterMenu
            label="Stato"
            options={STATUS_FILTERS}
            value={currentStatus}
            onChange={handleFilterChange}
          />

          {/* Export buttons */}
          <div className="flex gap-2">
            <a
              href={csvHref}
              download
              className="font-body text-xs px-4 py-2 rounded border border-bs-cream/20 text-bs-cream/70 hover:text-bs-cream hover:border-bs-cream/40 transition-colors text-center"
            >
              ↓ ESPORTA CSV
            </a>
            <a
              href={xlsxHref}
              download
              onClick={handleXlsxExport}
              aria-busy={exporting}
              className={`font-body text-xs px-4 py-2 rounded border border-bs-cream/20 text-bs-cream/70 hover:text-bs-cream hover:border-bs-cream/40 transition-colors text-center ${
                exporting ? "pointer-events-none opacity-50" : ""
              }`}
            >
              {exporting ? "↓ PREPARO EXCEL..." : "↓ ESPORTA EXCEL"}
            </a>
          </div>
        </div>

        {/* Table */}
        {visibleRegistrations.length === 0 ? (
          total === 0 ? (
            <EmptyState
              index="00"
              title="Nessuna registrazione ancora."
              description="Le iscrizioni appariranno qui appena gli utenti si registrano."
              illustration="empty-list"
            />
          ) : searchQuery.trim() ? (
            <EmptyState
              title="Nessun risultato per questa ricerca."
              action={{ label: "Pulisci la ricerca", onClick: () => setSearchQuery("") }}
            />
          ) : (
            <EmptyState
              title="Nessun risultato per questo filtro."
              action={{ label: "Togli il filtro", onClick: () => handleFilterChange("") }}
            />
          )
        ) : (
          <>
            {/* Mobile cards */}
            <div className="flex flex-col gap-3 sm:hidden">
              {visibleRegistrations.map((reg) => (
                <motion.div
                  key={reg.id}
                  layout="position"
                  transition={REORDER}
                  className="firma-reveal bg-bs-cream/5 rounded-lg p-4 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-body text-sm text-bs-cream">
                      {reg.subscriber?.email ?? "—"}
                    </p>
                    <EventCountBadge count={reg.eventCount} />
                  </div>
                  {reg.subscriber?.name && (
                    <p className="font-body text-xs text-bs-cream/50">{reg.subscriber.name}</p>
                  )}
                  <div className="flex items-center gap-3">
                    <SubscriberStatus status={reg.subscriber?.status ?? null} />
                    <GenderLabel gender={reg.subscriber?.gender ?? null} />
                  </div>
                  <p className="font-body text-xs text-bs-cream/30">
                    {formatDate(reg.registered_at)}
                  </p>
                  <AttendanceControl
                    attended={isAttended(reg)}
                    busy={!!reg.subscriber && busyIds.includes(reg.subscriber.id)}
                    who={whoOf(reg)}
                    onToggle={() => void handleToggleAttendance(reg)}
                  />
                </motion.div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full font-body text-xs" aria-label="Lista registrazioni">
                <thead>
                  <tr className="text-bs-cream/50 text-left border-b border-bs-cream/10">
                    <th scope="col" className="pb-2 pr-4">
                      Email
                    </th>
                    <th scope="col" className="pb-2 pr-4">
                      Nome
                    </th>
                    <th scope="col" className="pb-2 pr-4">
                      Genere
                    </th>
                    <th scope="col" className="pb-2 pr-4">
                      Status
                    </th>
                    <th scope="col" className="pb-2 pr-4">
                      Data
                    </th>
                    <th scope="col" className="pb-2 pr-4">
                      Sorgente
                    </th>
                    <th scope="col" className="pb-2">
                      Presenza
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRegistrations.map((reg) => (
                    <motion.tr
                      key={reg.id}
                      layout="position"
                      transition={REORDER}
                      className="firma-reveal border-b border-bs-cream/5"
                    >
                      <td className="py-2 pr-4 text-bs-cream">
                        <span className="inline-flex items-center gap-2">
                          {reg.subscriber?.email ?? "—"}
                          <EventCountBadge count={reg.eventCount} />
                        </span>
                      </td>
                      <td className="py-2 pr-4 text-bs-cream/60">{reg.subscriber?.name ?? "—"}</td>
                      <td className="py-2 pr-4">
                        <GenderLabel gender={reg.subscriber?.gender ?? null} />
                      </td>
                      <td className="py-2 pr-4">
                        <SubscriberStatus status={reg.subscriber?.status ?? null} />
                      </td>
                      <td className="py-2 pr-4 text-bs-cream/40 whitespace-nowrap">
                        {formatDate(reg.registered_at)}
                      </td>
                      <td className="py-2 pr-4 text-bs-cream/30">{reg.source ?? "—"}</td>
                      <td className="py-2">
                        <AttendanceControl
                          attended={isAttended(reg)}
                          busy={!!reg.subscriber && busyIds.includes(reg.subscriber.id)}
                          who={whoOf(reg)}
                          onToggle={() => void handleToggleAttendance(reg)}
                        />
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {total > pageSize && (
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="font-body text-xs text-bs-cream/40">
                  Pagina {page} di {totalPages} &middot; {total} registrazioni totali
                </p>
                <div className="flex gap-2">
                  <Link
                    href={buildHref({ page: String(page - 1) })}
                    aria-disabled={page === 1}
                    className={`font-body text-xs px-3 py-2 rounded border border-bs-cream/10 text-bs-cream/70 hover:text-bs-cream transition-colors ${
                      page === 1 ? "pointer-events-none opacity-40" : ""
                    }`}
                  >
                    Precedente
                  </Link>
                  <Link
                    href={buildHref({ page: String(page + 1) })}
                    aria-disabled={page >= totalPages}
                    className={`font-body text-xs px-3 py-2 rounded border border-bs-cream/10 text-bs-cream/70 hover:text-bs-cream transition-colors ${
                      page >= totalPages ? "pointer-events-none opacity-40" : ""
                    }`}
                  >
                    Successiva
                  </Link>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </MotionConfig>
  );
}
