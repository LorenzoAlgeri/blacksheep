"use client";

/**
 * F3 — paper plane on a successful send: the sheet folds and flies away
 * (~860 ms, once per send), then the toast with the number of recipients.
 * Decorative only: aria-hidden, never blocks input, hidden with reduced motion
 * (the toast still says it).
 * Reference: pixlpin.com/d/paper-plane-email-send.
 */
import { useEffect, useState } from "react";
import { FirmaIcon } from "../icons";

const TOTAL_MS = 900;

export function PaperPlane({ playKey, onDone }: { playKey: string | null; onDone?: () => void }) {
  const [finished, setFinished] = useState<string | null>(null);

  useEffect(() => {
    if (!playKey) return;
    const id = setTimeout(() => {
      setFinished(playKey);
      onDone?.();
    }, TOTAL_MS);
    return () => clearTimeout(id);
  }, [playKey, onDone]);

  if (!playKey || finished === playKey) return null;
  return (
    <div key={playKey} className="firma-plane" aria-hidden="true">
      <div className="firma-plane__sheet" />
      <FirmaIcon name="send" className="firma-plane__shape" size={72} />
    </div>
  );
}
