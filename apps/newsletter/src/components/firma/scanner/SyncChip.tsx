"use client";

/**
 * B11 — the offline queue state goes from "N da sincronizzare" to
 * "Sincronizzato" (for a moment) instead of a line of grey text.
 * References: pixlpin.com/d/interactive-data-sync-toast-alert-states,
 * pixlpin.com/d/account-sync-status-micro-interaction.
 */
import { useEffect, useState } from "react";
import { FirmaIcon } from "../icons";

const SYNCED_MS = 3000;

export function SyncChip({ pending }: { pending: number }) {
  const [previous, setPrevious] = useState(pending);
  const [justSynced, setJustSynced] = useState(false);

  // Adjust state while rendering when the prop changes (no effect cascade).
  if (pending !== previous) {
    setPrevious(pending);
    setJustSynced(previous > 0 && pending === 0);
  }

  useEffect(() => {
    if (!justSynced) return;
    const id = setTimeout(() => setJustSynced(false), SYNCED_MS);
    return () => clearTimeout(id);
  }, [justSynced]);

  if (pending > 0) {
    return (
      <span className="firma-sync" data-state="pending">
        <FirmaIcon name="cloud-off" size={14} />
        {`${pending} da sincronizzare`}
      </span>
    );
  }
  if (justSynced) {
    return (
      <span className="firma-sync" data-state="synced">
        <FirmaIcon name="cloud-sync" size={14} />
        Sincronizzato
      </span>
    );
  }
  return null;
}
