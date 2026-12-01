"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Users, CheckCircle, Clock, Ban, Unlock, Trash2, ShieldX } from "lucide-react";
import { basePath } from "@/lib/base-path";
import { useToast } from "@/components/firma/toast";
import { SlidingTabs } from "@/components/firma/SlidingTabs";
import { StatusBadge } from "@/components/firma/StatusBadge";
import { SkeletonRows } from "@/components/firma/Banner";
import { EmptyState } from "@/components/firma/EmptyState";
import { subscriberBadge } from "@/components/firma/admin/badge-status";
import { matchesQuery } from "@/components/firma/admin/subscriber-search";
import { SearchPill } from "@/components/firma/admin/SearchPill";
import { SelectionBar } from "@/components/firma/admin/SelectionBar";

type Subscriber = {
  id: string;
  email: string;
  name: string | null;
  status: string;
  created_at: string | null;
  subscribed_at: string | null;
  confirmed_at: string | null;
  follow_up_count: number | null;
  follow_up_last_sent_at: string | null;
  /** Not returned by the list API today; searched when present. */
  phone?: string | null;
  instagram?: string | null;
};

type Tab = "confirmed" | "pending" | "blocked" | "expired";
type FollowUpMode = "all" | "selected" | "oldest";

const FOLLOW_UP_INTERVAL_HOURS = 48;
const FOLLOW_UP_MAX_ATTEMPTS = 3;

/**
 * B5: a row removed by an action lets go and slides out (300 ms, the
 * project's one curve). Rows hidden by the search leave at once.
 */
const ROW_VARIANTS = {
  exit: (animated: boolean) =>
    animated
      ? { opacity: 0, x: 32, transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const } }
      : { opacity: 0, transition: { duration: 0 } },
};

function getSignupDate(subscriber: Subscriber): string | null {
  return subscriber.subscribed_at ?? subscriber.created_at;
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("it-IT");
}

function getPendingDays(subscriber: Subscriber): number {
  const signup = getSignupDate(subscriber);
  if (!signup) return 0;
  const diffMs = Date.now() - new Date(signup).getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

function getFollowUpCount(subscriber: Subscriber): number {
  const count = subscriber.follow_up_count ?? 0;
  return Math.max(0, count);
}

function getNextDueAt(subscriber: Subscriber): string | null {
  const count = getFollowUpCount(subscriber);
  if (count >= FOLLOW_UP_MAX_ATTEMPTS) return null;

  const baseDate = subscriber.follow_up_last_sent_at ?? getSignupDate(subscriber);
  if (!baseDate) return null;

  const nextDue = new Date(baseDate);
  nextDue.setHours(nextDue.getHours() + FOLLOW_UP_INTERVAL_HOURS);
  return nextDue.toISOString();
}

function isEligibleForFollowUp(subscriber: Subscriber): boolean {
  if (subscriber.status !== "pending") return false;
  const count = getFollowUpCount(subscriber);
  if (count >= FOLLOW_UP_MAX_ATTEMPTS) return false;

  const nextDue = getNextDueAt(subscriber);
  if (!nextDue) return true;

  return new Date(nextDue).getTime() <= Date.now();
}

function getFollowUpStatus(subscriber: Subscriber) {
  const count = getFollowUpCount(subscriber);
  if (count >= FOLLOW_UP_MAX_ATTEMPTS) {
    return { symbol: "⛔", label: "Limite raggiunto", color: "text-bs-burgundy" };
  }
  if (isEligibleForFollowUp(subscriber)) {
    return { symbol: "⚡", label: "Invio disponibile", color: "text-bs-green" };
  }
  return { symbol: "🕒", label: "In attesa finestra", color: "text-bs-cream/60" };
}

const TABS: { key: Tab; label: string }[] = [
  { key: "confirmed", label: "Confermati" },
  { key: "pending", label: "In attesa" },
  { key: "blocked", label: "Bloccati" },
  // Sunset policy: never-confirmed addresses parked after 14 days. Visible so
  // a drop in "In attesa" has somewhere to be accounted for.
  { key: "expired", label: "Scaduti" },
];

export function SubscriberTable() {
  const toast = useToast();
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [rowsLoading, setRowsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("confirmed");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalSubscribers, setTotalSubscribers] = useState(0);
  const [filteredTotal, setFilteredTotal] = useState(0);
  const [followUpAvailable, setFollowUpAvailable] = useState(true);
  const [followUpReadyCount, setFollowUpReadyCount] = useState(0);
  const [statusCounts, setStatusCounts] = useState<Record<Tab, number>>({
    confirmed: 0,
    pending: 0,
    blocked: 0,
    expired: 0,
  });
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const [selectedPendingIds, setSelectedPendingIds] = useState<string[]>([]);
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [previewAll, setPreviewAll] = useState(false);
  const [exitAnimated, setExitAnimated] = useState(false);
  const requestId = useRef(0);
  const pageSize = 100;

  /**
   * Loads the current tab/page. A silent refresh (after an action) keeps
   * the rows on screen so exits and counters can animate; a normal load
   * swaps only the rows region for the skeleton.
   */
  const fetchSubscribers = useCallback(
    (options: { silent?: boolean } = {}) => {
      const id = ++requestId.current;
      if (!options.silent) setRowsLoading(true);
      setError(null);
      const offset = (currentPage - 1) * pageSize;

      return fetch(
        `${basePath}/api/admin/subscribers?status=${activeTab}&limit=${pageSize}&offset=${offset}`,
      )
        .then((response) => {
          if (!response.ok) {
            throw new Error("Failed to fetch subscribers");
          }

          return response.json();
        })
        .then((data) => {
          if (id !== requestId.current) return;
          const currentSubscribers: Subscriber[] = data.subscribers ?? [];
          setSubscribers(currentSubscribers);
          setTotalSubscribers(typeof data.total === "number" ? data.total : 0);
          setFilteredTotal(typeof data.filteredTotal === "number" ? data.filteredTotal : 0);
          setFollowUpAvailable(data.followUpAvailable !== false);
          setFollowUpReadyCount(
            typeof data.followUpReadyCount === "number" ? data.followUpReadyCount : 0,
          );
          setStatusCounts({
            confirmed: Number(data.statusCounts?.confirmed ?? 0),
            pending: Number(data.statusCounts?.pending ?? 0),
            blocked: Number(data.statusCounts?.blocked ?? 0),
            expired: Number(data.statusCounts?.expired ?? 0),
          });

          const pendingIds = currentSubscribers
            .filter((subscriber) => subscriber.status === "pending")
            .map((subscriber) => subscriber.id);
          // A fresh load selects every pending row (as before); a silent
          // refresh keeps the admin's own selection.
          setSelectedPendingIds((current) =>
            options.silent ? current.filter((id) => pendingIds.includes(id)) : pendingIds,
          );
          setHasLoaded(true);
          setRowsLoading(false);
        })
        .catch(() => {
          if (id !== requestId.current) return;
          setError("Errore nel caricamento degli iscritti.");
          setRowsLoading(false);
        });
    },
    [activeTab, currentPage],
  );

  useEffect(() => {
    // Initial load and every tab/page change. setState happens in the
    // fetch callbacks, not synchronously in the effect body.
    void fetchSubscribers();
  }, [fetchSubscribers]);

  const changeTab = (tab: Tab) => {
    if (tab === activeTab) return;
    setActiveTab(tab);
    setCurrentPage(1);
    setPreviewAll(false);
  };

  const changeQuery = (value: string) => {
    setExitAnimated(false);
    setQuery(value);
  };

  const removeRow = (id: string) => {
    setExitAnimated(true);
    setSubscribers((rows) => rows.filter((row) => row.id !== id));
    setSelectedPendingIds((ids) => ids.filter((item) => item !== id));
  };

  const patchStatus = (id: string, action: "block" | "unblock") =>
    fetch(`${basePath}/api/admin/subscribers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });

  const handleAction = async (subscriber: Subscriber, action: "block" | "unblock") => {
    setActionLoading(subscriber.id);
    try {
      const res = await patchStatus(subscriber.id, action);
      if (!res.ok) {
        toast.show({ message: "Operazione non riuscita. Riprova.", tone: "error" });
        return;
      }
      removeRow(subscriber.id);
      if (action === "block") {
        // No Annulla: "unblock" on the API sets the status to "unsubscribed",
        // so it would not bring back the previous state.
        toast.show({ message: "Iscritto bloccato.", tone: "success" });
      } else {
        // Undoing an unblock is real: "block" restores exactly "blocked".
        toast.show({
          message: "Iscritto sbloccato.",
          tone: "success",
          action: {
            label: "Annulla",
            onAction: () => {
              void patchStatus(subscriber.id, "block")
                .then((undo) => {
                  if (!undo.ok) throw new Error("undo failed");
                  toast.show({ message: "Blocco ripristinato.", tone: "info" });
                  void fetchSubscribers({ silent: true });
                })
                .catch(() =>
                  toast.show({
                    message: "Non sono riuscito a ripristinare il blocco.",
                    tone: "error",
                  }),
                );
            },
          },
        });
      }
      void fetchSubscribers({ silent: true });
    } catch {
      toast.show({ message: "Errore di rete. Riprova.", tone: "error" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (id: string) => {
    setActionLoading(id);
    try {
      const res = await fetch(`${basePath}/api/admin/subscribers/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setConfirmDelete(null);
        removeRow(id);
        toast.show({ message: "Iscritto eliminato.", tone: "success" });
        void fetchSubscribers({ silent: true });
      } else {
        toast.show({ message: "Eliminazione non riuscita. Riprova.", tone: "error" });
      }
    } catch {
      toast.show({ message: "Errore di rete. Riprova.", tone: "error" });
    } finally {
      setActionLoading(null);
    }
  };

  // B16: the search only sees the rows of the page already loaded.
  const visibleSubscribers = subscribers.filter((subscriber) => matchesQuery(subscriber, query));
  const visiblePending = visibleSubscribers.filter((subscriber) => subscriber.status === "pending");
  const visiblePendingIds = new Set(visiblePending.map((subscriber) => subscriber.id));
  // B4 + B16: what the bar counts is exactly what "Invia ai selezionati" sends.
  const selectedVisibleIds = selectedPendingIds.filter((id) => visiblePendingIds.has(id));

  const sendFollowUp = async (mode: FollowUpMode) => {
    setFollowUpLoading(true);

    const body: { mode: FollowUpMode; subscriberIds?: string[]; oldestCount?: number } = { mode };

    if (mode === "selected") {
      body.subscriberIds = selectedVisibleIds;
    }

    if (mode === "oldest") {
      body.oldestCount = 1;
    }

    try {
      const response = await fetch(`${basePath}/api/admin/follow-up`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = await response.json();
      if (!response.ok) {
        toast.show({ message: payload.error ?? "Errore invio follow-up.", tone: "error" });
        return;
      }

      // E-mails cannot be called back: never an Annulla here.
      toast.show({
        message: `Follow-up inviati: ${payload.sent}. Saltati: ${payload.skipped}. Errori: ${payload.errors}.`,
        tone: payload.errors > 0 ? "error" : "success",
      });
      void fetchSubscribers({ silent: true });
    } catch {
      toast.show({ message: "Errore di rete durante l'invio follow-up.", tone: "error" });
    } finally {
      setFollowUpLoading(false);
    }
  };

  const togglePendingSelection = (id: string) => {
    setSelectedPendingIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  };

  const selectAllPending = () => {
    setSelectedPendingIds((current) => [
      ...current.filter((id) => !visiblePendingIds.has(id)),
      ...visiblePending.map((subscriber) => subscriber.id),
    ]);
    setPreviewAll(false);
  };

  const clearPendingSelection = () => {
    setSelectedPendingIds([]);
  };

  const isPreviewed = (subscriber: Subscriber) =>
    previewAll && subscriber.status === "pending" && !selectedPendingIds.includes(subscriber.id);

  const confirmed = statusCounts.confirmed;
  const pending = statusCounts.pending;
  const blocked = statusCounts.blocked;
  const exhaustedPending = visiblePending.filter(
    (subscriber) => getFollowUpCount(subscriber) >= FOLLOW_UP_MAX_ATTEMPTS,
  ).length;
  const totalPages = Math.max(1, Math.ceil(filteredTotal / pageSize));

  if (!hasLoaded && error) {
    return (
      <div className="text-center py-12">
        <p className="font-body text-bs-burgundy mb-4">{error}</p>
        <button
          onClick={() => void fetchSubscribers()}
          className="font-body text-sm text-bs-cream/60 underline hover:text-bs-cream cursor-pointer"
        >
          Riprova
        </button>
      </div>
    );
  }

  if (!hasLoaded) {
    return <SkeletonRows rows={6} label="Caricamento iscritti" />;
  }

  const emptyAction =
    activeTab === "confirmed"
      ? { label: "Vedi chi è in attesa", onClick: () => changeTab("pending") }
      : { label: "Torna ai confermati", onClick: () => changeTab("confirmed") };

  return (
    <MotionConfig reducedMotion="user">
      <div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
          <div className="bg-bs-cream/5 rounded-lg p-4 text-center">
            <Users size={20} className="text-bs-cream mx-auto mb-1" />
            <p className="font-[family-name:var(--font-brand)] text-2xl text-bs-cream">
              {totalSubscribers}
            </p>
            <p className="font-body text-xs text-bs-cream/40">Totali</p>
          </div>
          <div className="bg-bs-cream/5 rounded-lg p-4 text-center">
            <CheckCircle size={20} className="text-bs-green mx-auto mb-1" />
            <p className="font-[family-name:var(--font-brand)] text-2xl text-bs-cream">
              {confirmed}
            </p>
            <p className="font-body text-xs text-bs-cream/40">Confermati</p>
          </div>
          <div className="bg-bs-cream/5 rounded-lg p-4 text-center">
            <Clock size={20} className="text-bs-cream/60 mx-auto mb-1" />
            <p className="font-[family-name:var(--font-brand)] text-2xl text-bs-cream">{pending}</p>
            <p className="font-body text-xs text-bs-cream/40">In attesa</p>
          </div>
          <div className="bg-bs-cream/5 rounded-lg p-4 text-center">
            <p className="text-bs-green mx-auto mb-1 text-lg">{"⚡"}</p>
            <p
              data-testid="followup-ready-count"
              className="font-[family-name:var(--font-brand)] text-2xl text-bs-cream"
            >
              {followUpAvailable ? followUpReadyCount : "-"}
            </p>
            <p className="font-body text-xs text-bs-cream/40">Follow-up pronti</p>
          </div>
          <div className="bg-bs-cream/5 rounded-lg p-4 text-center">
            <ShieldX size={20} className="text-bs-burgundy mx-auto mb-1" />
            <p className="font-[family-name:var(--font-brand)] text-2xl text-bs-cream">{blocked}</p>
            <p className="font-body text-xs text-bs-cream/40">Bloccati</p>
          </div>
        </div>

        <SlidingTabs
          id="subscriber-tabs"
          label="Stato iscritti"
          items={TABS.map((tab) => ({ ...tab, count: statusCounts[tab.key] }))}
          active={activeTab}
          onChange={(key) => changeTab(key as Tab)}
          controls="subscriber-rows"
          className="border-b border-bs-cream/10 mb-4"
        />

        <SearchPill
          label="Cerca iscritti"
          placeholder="Email, nome, telefono, IG (solo questa pagina)"
          value={query}
          onChange={changeQuery}
          resultCount={visibleSubscribers.length}
          className="mb-4"
        />

        {activeTab === "pending" && !rowsLoading && (
          <div className="mb-5 space-y-3">
            {followUpAvailable ? (
              <>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => sendFollowUp("all")}
                    disabled={followUpLoading}
                    className="font-body text-xs px-3 py-2 rounded border border-bs-cream/20 text-bs-cream hover:bg-bs-cream/10 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Invia follow-up a tutti
                  </button>
                  <button
                    onClick={() => sendFollowUp("oldest")}
                    disabled={followUpLoading}
                    className="font-body text-xs px-3 py-2 rounded border border-bs-cream/20 text-bs-cream hover:bg-bs-cream/10 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Invia al piu vecchio
                  </button>
                  <button
                    onClick={selectAllPending}
                    onMouseEnter={() => setPreviewAll(true)}
                    onMouseLeave={() => setPreviewAll(false)}
                    onFocus={() => setPreviewAll(true)}
                    onBlur={() => setPreviewAll(false)}
                    disabled={followUpLoading}
                    className="font-body text-xs px-3 py-2 rounded border border-bs-cream/10 text-bs-cream/70 hover:text-bs-cream transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Seleziona tutti
                  </button>
                </div>
                <SelectionBar
                  count={selectedVisibleIds.length}
                  sending={followUpLoading}
                  onSend={() => sendFollowUp("selected")}
                  onClear={clearPendingSelection}
                />
              </>
            ) : (
              <div className="bg-bs-cream/5 rounded-lg p-3 border border-bs-cream/10">
                <p className="font-body text-xs text-bs-cream/70">
                  Il tracciamento follow-up non e ancora attivo su questo database. Gli iscritti non
                  sono persi: per usare i follow-up devi applicare la migrazione dedicata.
                </p>
              </div>
            )}

            <div className="bg-bs-cream/5 rounded-lg p-3 border border-bs-cream/10">
              <p className="font-body text-xs text-bs-cream/70 mb-2">
                Legenda: {"⏳"} giorni in attesa, {"↻"} tentativi follow-up, {"⚡"} pronto ora,{" "}
                {"⏲"} in raffreddamento 48h, {"⛔"} limite massimo raggiunto (
                {FOLLOW_UP_MAX_ATTEMPTS}/{FOLLOW_UP_MAX_ATTEMPTS}).
              </p>
              <p className="font-body text-xs text-bs-cream/45">
                Follow-up automatico: max {FOLLOW_UP_MAX_ATTEMPTS} invii ogni{" "}
                {FOLLOW_UP_INTERVAL_HOURS}
                ore, da BLACK SHEEP &lt;the.blacksheep.night@gmail.com&gt;.
              </p>
              <p className="font-body text-xs text-bs-cream/45 mt-1">
                Pending con limite esaurito in pagina: {followUpAvailable ? exhaustedPending : "-"}
              </p>
            </div>
          </div>
        )}

        <div id="subscriber-rows" role="tabpanel" aria-label="Iscritti">
          {rowsLoading ? (
            <SkeletonRows rows={6} label="Caricamento iscritti" />
          ) : error ? (
            <div className="text-center py-12">
              <p className="font-body text-bs-burgundy mb-4">{error}</p>
              <button
                onClick={() => void fetchSubscribers()}
                className="font-body text-sm text-bs-cream/60 underline hover:text-bs-cream cursor-pointer"
              >
                Riprova
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-3 sm:hidden">
                <AnimatePresence initial={false} custom={exitAnimated}>
                  {visibleSubscribers.map((subscriber) => {
                    const status = getFollowUpStatus(subscriber);
                    const pendingDays = getPendingDays(subscriber);
                    const followUpCount = getFollowUpCount(subscriber);

                    return (
                      <motion.div
                        key={subscriber.id}
                        layout="position"
                        variants={ROW_VARIANTS}
                        custom={exitAnimated}
                        exit="exit"
                        className="firma-reveal bg-bs-cream/5 rounded-lg p-4 space-y-2"
                        data-select-preview={isPreviewed(subscriber) ? "true" : undefined}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-body text-sm text-bs-cream truncate pr-2">
                            {subscriber.email}
                          </p>
                          <SubscriberBadge status={subscriber.status} />
                        </div>

                        {activeTab === "pending" && (
                          <label className="flex items-center gap-2 font-body text-xs text-bs-cream/70">
                            <input
                              type="checkbox"
                              disabled={!followUpAvailable}
                              checked={selectedPendingIds.includes(subscriber.id)}
                              onChange={() => togglePendingSelection(subscriber.id)}
                              className="accent-bs-cream"
                            />
                            Seleziona per follow-up
                          </label>
                        )}

                        <div className="flex items-center justify-between font-body text-xs text-bs-cream/40">
                          <span>{subscriber.name ?? "—"}</span>
                          <span>{formatDate(getSignupDate(subscriber))}</span>
                        </div>

                        {subscriber.status === "pending" && (
                          <p className={`font-body text-xs ${status.color}`}>
                            {followUpAvailable
                              ? `${status.symbol} ${status.label} | ⏳ ${pendingDays}g | ↻ ${followUpCount}/${FOLLOW_UP_MAX_ATTEMPTS}`
                              : `⏳ ${pendingDays}g | Follow-up non attivo`}
                          </p>
                        )}

                        <div className="flex gap-2 pt-1">
                          <ActionButtons
                            subscriber={subscriber}
                            activeTab={activeTab}
                            actionLoading={actionLoading}
                            confirmDelete={confirmDelete}
                            onAction={handleAction}
                            onConfirmDelete={setConfirmDelete}
                          />
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>

              <div className="hidden sm:block">
                <table className="w-full font-body text-xs">
                  <thead>
                    <tr className="text-bs-cream/50 text-left border-b border-bs-cream/10">
                      {activeTab === "pending" && <th className="pb-2 pr-3">Sel</th>}
                      <th className="pb-2 pr-4">Email</th>
                      <th className="pb-2 pr-4">Nome</th>
                      <th className="pb-2 pr-4">Stato</th>
                      <th className="pb-2 pr-4">Data</th>
                      <th className="pb-2 pr-4">Follow-up</th>
                      <th className="pb-2 text-right">Azioni</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence initial={false} custom={exitAnimated}>
                      {visibleSubscribers.map((subscriber) => {
                        const status = getFollowUpStatus(subscriber);
                        const pendingDays = getPendingDays(subscriber);
                        const followUpCount = getFollowUpCount(subscriber);
                        const nextDueAt = getNextDueAt(subscriber);

                        return (
                          <motion.tr
                            key={subscriber.id}
                            layout="position"
                            variants={ROW_VARIANTS}
                            custom={exitAnimated}
                            exit="exit"
                            className="firma-reveal border-b border-bs-cream/5"
                            data-select-preview={isPreviewed(subscriber) ? "true" : undefined}
                          >
                            {activeTab === "pending" && (
                              <td className="py-2 pr-3">
                                <input
                                  type="checkbox"
                                  aria-label={`Seleziona ${subscriber.email}`}
                                  disabled={!followUpAvailable}
                                  checked={selectedPendingIds.includes(subscriber.id)}
                                  onChange={() => togglePendingSelection(subscriber.id)}
                                  className="accent-bs-cream"
                                />
                              </td>
                            )}
                            <td className="py-2 pr-4 text-bs-cream">{subscriber.email}</td>
                            <td className="py-2 pr-4 text-bs-cream/60">{subscriber.name ?? "—"}</td>
                            <td className="py-2 pr-4">
                              <SubscriberBadge status={subscriber.status} />
                            </td>
                            <td className="py-2 pr-4 text-bs-cream/40 whitespace-nowrap">
                              {formatDate(getSignupDate(subscriber))}
                            </td>
                            <td className="py-2 pr-4 text-bs-cream/50">
                              {subscriber.status === "pending" ? (
                                <div className="space-y-0.5">
                                  {followUpAvailable ? (
                                    <>
                                      <p className={`whitespace-nowrap ${status.color}`}>
                                        {status.symbol} {"⏳"} {pendingDays}g | {"↻"}{" "}
                                        {followUpCount}/{FOLLOW_UP_MAX_ATTEMPTS}
                                      </p>
                                      <p className="text-[11px] text-bs-cream/35 whitespace-nowrap">
                                        Ultimo: {formatDate(subscriber.follow_up_last_sent_at)} |
                                        Prossimo: {formatDate(nextDueAt)}
                                      </p>
                                    </>
                                  ) : (
                                    <p className="text-[11px] text-bs-cream/35 whitespace-nowrap">
                                      Follow-up non attivo su questo database
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-bs-cream/20">{"—"}</span>
                              )}
                            </td>
                            <td className="py-2 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <ActionButtons
                                  subscriber={subscriber}
                                  activeTab={activeTab}
                                  actionLoading={actionLoading}
                                  confirmDelete={confirmDelete}
                                  onAction={handleAction}
                                  onConfirmDelete={setConfirmDelete}
                                />
                              </div>
                            </td>
                          </motion.tr>
                        );
                      })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>

              {subscribers.length === 0 && (
                <EmptyState
                  index="00"
                  title="Nessun iscritto in questa sezione."
                  illustration="empty-list"
                  action={emptyAction}
                />
              )}

              {subscribers.length > 0 && visibleSubscribers.length === 0 && (
                <EmptyState
                  title="Nessun risultato in questa pagina."
                  description="La ricerca guarda solo gli iscritti già caricati qui."
                  action={{ label: "Pulisci la ricerca", onClick: () => changeQuery("") }}
                />
              )}
            </>
          )}
        </div>

        {filteredTotal > pageSize && (
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-body text-xs text-bs-cream/40">
              Pagina {currentPage} di {totalPages} · {filteredTotal} iscritti in questa sezione
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                disabled={currentPage === 1}
                className="font-body text-xs px-3 py-2 rounded border border-bs-cream/10 text-bs-cream/70 hover:text-bs-cream transition-colors disabled:opacity-40 cursor-pointer"
              >
                Precedente
              </button>
              <button
                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                disabled={currentPage >= totalPages}
                className="font-body text-xs px-3 py-2 rounded border border-bs-cream/10 text-bs-cream/70 hover:text-bs-cream transition-colors disabled:opacity-40 cursor-pointer"
              >
                Successiva
              </button>
            </div>
          </div>
        )}

        {confirmDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-subscriber-text"
              className="bg-[#0a0a0a] border border-bs-cream/10 rounded-lg p-6 max-w-sm mx-4"
              onKeyDown={(e) => {
                if (e.key === "Escape") setConfirmDelete(null);
              }}
            >
              <p id="delete-subscriber-text" className="font-body text-sm text-bs-cream mb-4">
                Eliminare definitivamente questo iscritto? L&apos;azione non puo essere annullata.
              </p>
              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="font-body text-xs text-bs-cream/50 px-4 py-2 rounded hover:text-bs-cream transition-colors cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  onClick={() => handleDelete(confirmDelete)}
                  disabled={actionLoading === confirmDelete}
                  className="font-body text-xs text-bs-cream bg-bs-burgundy/40 px-4 py-2 rounded hover:bg-bs-burgundy/60 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {actionLoading === confirmDelete ? "Eliminazione..." : "Elimina"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}

/** B6 — shared badge; unknown database states show nothing rather than crash. */
function SubscriberBadge({ status }: { status: string }) {
  const badge = subscriberBadge(status);
  if (!badge) return null;
  return <StatusBadge status={badge.status} label={badge.label} className="flex-shrink-0" />;
}

function ActionButtons({
  subscriber,
  activeTab,
  actionLoading,
  confirmDelete,
  onAction,
  onConfirmDelete,
}: {
  subscriber: Subscriber;
  activeTab: Tab;
  actionLoading: string | null;
  confirmDelete: string | null;
  onAction: (subscriber: Subscriber, action: "block" | "unblock") => void;
  onConfirmDelete: (id: string | null) => void;
}) {
  const isLoading = actionLoading === subscriber.id;
  const isConfirming = confirmDelete === subscriber.id;

  return (
    <>
      {activeTab === "blocked" ? (
        <button
          onClick={() => onAction(subscriber, "unblock")}
          disabled={isLoading}
          title="Sblocca"
          aria-label={`Sblocca ${subscriber.email}`}
          className="p-1.5 rounded text-bs-cream/40 hover:text-bs-green hover:bg-bs-green/10 transition-colors disabled:opacity-50 cursor-pointer"
        >
          <Unlock size={14} />
        </button>
      ) : (
        <button
          onClick={() => onAction(subscriber, "block")}
          disabled={isLoading}
          title="Blocca"
          aria-label={`Blocca ${subscriber.email}`}
          className="p-1.5 rounded text-bs-cream/40 hover:text-bs-burgundy hover:bg-bs-burgundy/10 transition-colors disabled:opacity-50 cursor-pointer"
        >
          <Ban size={14} />
        </button>
      )}
      <button
        onClick={() => onConfirmDelete(isConfirming ? null : subscriber.id)}
        disabled={isLoading}
        title="Elimina"
        aria-label={`Elimina ${subscriber.email}`}
        className="p-1.5 rounded text-bs-cream/40 hover:text-bs-burgundy hover:bg-bs-burgundy/10 transition-colors disabled:opacity-50 cursor-pointer"
      >
        <Trash2 size={14} />
      </button>
    </>
  );
}
