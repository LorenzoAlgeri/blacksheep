"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Pencil, Trash2, Users } from "lucide-react";
import { basePath } from "@/lib/base-path";
import { useToast } from "@/components/firma/toast";
import { StatusBadge } from "@/components/firma/StatusBadge";
import { SkeletonRows } from "@/components/firma/Banner";
import { EmptyState } from "@/components/firma/EmptyState";
import { Dialog } from "@/components/dialog/Dialog";
import { DialogHeader } from "@/components/dialog/DialogHeader";
import { DialogContent } from "@/components/dialog/DialogContent";
import { DialogFooter } from "@/components/dialog/DialogFooter";

type AdminEvent = {
  id: string;
  title: string;
  slug: string;
  event_date: string;
  venue: string;
  description: string | null;
  capacity: number | null;
  status: "draft" | "published" | "archived";
  published_at: string | null;
  created_at: string | null;
  created_by: string | null;
};

type ApiResponse = {
  events: AdminEvent[];
  total: number;
  page: number;
  pageSize: number;
};

const PAGE_SIZE = 20;

function formatEventDate(iso: string): string {
  return new Date(iso).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** B5: a row that leaves the list lets go and slides out (300 ms). */
const ROW_EXIT = {
  opacity: 0,
  x: 32,
  transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const },
};

/** B6 — the shared badge replaces the old EventStatusBadge. */
function EventStatusBadge({ status }: { status: AdminEvent["status"] }) {
  return <StatusBadge status={status} className="flex-shrink-0" />;
}

export function EventsTable() {
  const toast = useToast();
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<AdminEvent | null>(null);
  const [archiveLoading, setArchiveLoading] = useState(false);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const fetchEvents = useCallback(
    (options: { silent?: boolean } = {}) => {
      if (!options.silent) setLoading(true);
      setError(null);
      fetch(`${basePath}/api/admin/events?page=${page}&pageSize=${PAGE_SIZE}&sort=event_date_desc`)
        .then((res) => {
          if (!res.ok) throw new Error("Failed to fetch events");
          return res.json() as Promise<ApiResponse>;
        })
        .then((data) => {
          setEvents(data.events ?? []);
          setTotal(typeof data.total === "number" ? data.total : 0);
          setHasLoaded(true);
          setLoading(false);
        })
        .catch(() => {
          setError("Errore nel caricamento degli eventi.");
          setLoading(false);
        });
    },
    [page],
  );

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const setLocalStatus = (id: string, status: AdminEvent["status"]) =>
    setEvents((list) => list.map((e) => (e.id === id ? { ...e, status } : e)));

  /** Archive is a soft delete (status only), so Annulla can really restore it. */
  const restoreStatus = async (event: AdminEvent, previous: AdminEvent["status"]) => {
    try {
      const res = await fetch(`${basePath}/api/admin/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: previous }),
      });
      if (!res.ok) throw new Error("restore failed");
      setLocalStatus(event.id, previous);
      toast.show({ message: "Evento ripristinato.", tone: "info" });
      fetchEvents({ silent: true });
    } catch {
      toast.show({ message: "Non sono riuscito a ripristinare l'evento.", tone: "error" });
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    const target = archiveTarget;
    setArchiveLoading(true);
    try {
      const res = await fetch(`${basePath}/api/admin/events/${target.id}`, {
        method: "DELETE",
      });
      if (res.ok || res.status === 204) {
        setArchiveTarget(null);
        setLocalStatus(target.id, "archived");
        toast.show({
          message: "Evento archiviato.",
          tone: "success",
          action:
            target.status !== "archived"
              ? { label: "Annulla", onAction: () => void restoreStatus(target, target.status) }
              : undefined,
        });
        fetchEvents({ silent: true });
      } else {
        setArchiveTarget(null);
        toast.show({ message: "Errore durante l'archiviazione. Riprova.", tone: "error" });
      }
    } catch {
      setArchiveTarget(null);
      toast.show({ message: "Errore di rete. Riprova.", tone: "error" });
    } finally {
      setArchiveLoading(false);
    }
  };

  if (loading && !hasLoaded) {
    return <SkeletonRows rows={5} label="Caricamento eventi" />;
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="font-body text-bs-burgundy mb-4">{error}</p>
        <button
          onClick={() => fetchEvents()}
          className="font-body text-sm text-bs-cream/60 underline hover:text-bs-cream cursor-pointer"
        >
          Riprova
        </button>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div>
        {loading ? (
          <SkeletonRows rows={5} label="Caricamento eventi" />
        ) : events.length === 0 ? (
          <EmptyState
            index="00"
            title="Nessun evento"
            description="La prossima serata parte da qui."
            illustration="calendar"
            action={{ label: "Crea il primo evento", href: "/admin/events/new" }}
          />
        ) : (
          <>
            {/* Mobile card list */}
            <div className="flex flex-col gap-3 sm:hidden">
              <AnimatePresence initial={false}>
                {events.map((event) => (
                  <motion.div
                    key={event.id}
                    layout="position"
                    exit={ROW_EXIT}
                    className="firma-reveal bg-bs-cream/5 rounded-lg p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-body text-sm text-bs-cream">{event.title}</p>
                      <EventStatusBadge status={event.status} />
                    </div>
                    <p className="font-body text-xs text-bs-cream/40">{event.venue}</p>
                    <p className="font-body text-xs text-bs-cream/40">
                      {formatEventDate(event.event_date)}
                    </p>
                    {event.capacity !== null && (
                      <p className="font-body text-xs text-bs-cream/40">Cap. {event.capacity}</p>
                    )}
                    <div className="flex gap-2 pt-1">
                      <Link
                        href={`/admin/events/${event.id}/registrations`}
                        title="Iscritti"
                        aria-label={`Iscritti di ${event.title}`}
                        className="p-1.5 rounded text-bs-cream/40 hover:text-bs-cream hover:bg-bs-cream/10 transition-colors"
                      >
                        <Users size={14} />
                      </Link>
                      <Link
                        href={`/admin/events/${event.id}`}
                        title="Modifica"
                        aria-label={`Modifica ${event.title}`}
                        className="p-1.5 rounded text-bs-cream/40 hover:text-bs-cream hover:bg-bs-cream/10 transition-colors"
                      >
                        <Pencil size={14} />
                      </Link>
                      <button
                        onClick={() => setArchiveTarget(event)}
                        title="Archivia"
                        aria-label={`Archivia ${event.title}`}
                        className="p-1.5 rounded text-bs-cream/40 hover:text-bs-burgundy hover:bg-bs-burgundy/10 transition-colors cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            {/* Desktop table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full font-body text-xs">
                <thead>
                  <tr className="text-bs-cream/50 text-left border-b border-bs-cream/10">
                    <th className="pb-2 pr-4">Data</th>
                    <th className="pb-2 pr-4">Titolo</th>
                    <th className="pb-2 pr-4">Venue</th>
                    <th className="pb-2 pr-4">Cap.</th>
                    <th className="pb-2 pr-4">Status</th>
                    <th className="pb-2 text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={false}>
                    {events.map((event) => (
                      <motion.tr
                        key={event.id}
                        layout="position"
                        exit={ROW_EXIT}
                        className="firma-reveal border-b border-bs-cream/5"
                      >
                        <td className="py-2 pr-4 text-bs-cream/40 whitespace-nowrap">
                          {formatEventDate(event.event_date)}
                        </td>
                        <td className="py-2 pr-4 text-bs-cream">{event.title}</td>
                        <td className="py-2 pr-4 text-bs-cream/60">{event.venue}</td>
                        <td className="py-2 pr-4 text-bs-cream/40">
                          {event.capacity !== null ? event.capacity : "—"}
                        </td>
                        <td className="py-2 pr-4">
                          <EventStatusBadge status={event.status} />
                        </td>
                        <td className="py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              href={`/admin/events/${event.id}/registrations`}
                              title="Iscritti"
                              aria-label={`Iscritti di ${event.title}`}
                              className="p-1.5 rounded text-bs-cream/40 hover:text-bs-cream hover:bg-bs-cream/10 transition-colors"
                            >
                              <Users size={14} />
                            </Link>
                            <Link
                              href={`/admin/events/${event.id}`}
                              title="Modifica"
                              aria-label={`Modifica ${event.title}`}
                              className="p-1.5 rounded text-bs-cream/40 hover:text-bs-cream hover:bg-bs-cream/10 transition-colors"
                            >
                              <Pencil size={14} />
                            </Link>
                            <button
                              onClick={() => setArchiveTarget(event)}
                              title="Archivia"
                              aria-label={`Archivia ${event.title}`}
                              className="p-1.5 rounded text-bs-cream/40 hover:text-bs-burgundy hover:bg-bs-burgundy/10 transition-colors cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>

            {total > PAGE_SIZE && (
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="font-body text-xs text-bs-cream/40">
                  Pagina {page} di {totalPages} &middot; {total} eventi totali
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="font-body text-xs px-3 py-2 rounded border border-bs-cream/10 text-bs-cream/70 hover:text-bs-cream transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    Precedente
                  </button>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                    className="font-body text-xs px-3 py-2 rounded border border-bs-cream/10 text-bs-cream/70 hover:text-bs-cream transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    Successiva
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        <Dialog
          open={archiveTarget !== null}
          onClose={() => setArchiveTarget(null)}
          ariaLabelledBy="archive-event-title"
          ariaDescribedBy="archive-event-desc"
        >
          <DialogHeader id="archive-event-title">ARCHIVIARE EVENTO?</DialogHeader>
          <DialogContent id="archive-event-desc">
            {archiveTarget
              ? `L'evento "${archiveTarget.title}" verrà archiviato. Puoi ripristinarlo modificando lo status.`
              : ""}
          </DialogContent>
          <DialogFooter>
            <button
              onClick={() => setArchiveTarget(null)}
              disabled={archiveLoading}
              className="font-body text-xs text-bs-cream/50 px-4 py-2 rounded hover:text-bs-cream transition-colors disabled:opacity-50 cursor-pointer"
            >
              ANNULLA
            </button>
            <button
              onClick={handleArchive}
              disabled={archiveLoading}
              className="font-body text-xs text-bs-cream bg-bs-burgundy/40 px-4 py-2 rounded hover:bg-bs-burgundy/60 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {archiveLoading ? "Archiviazione..." : "ARCHIVIA"}
            </button>
          </DialogFooter>
        </Dialog>
      </div>
    </MotionConfig>
  );
}
