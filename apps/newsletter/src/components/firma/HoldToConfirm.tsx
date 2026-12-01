"use client";

/**
 * F2 — "hold to send" for the irreversible send to everyone. The button
 * fills with burgundy while held (1.2 s of the user's own time, not an
 * animation); releasing early rolls it back. Keyboard: hold Space or
 * Enter. Screen-reader and switch users get a confirm dialog instead.
 * Reference: pixlpin.com/d/hold-to-confirm-delete-interaction.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Dialog } from "@/components/dialog";

interface HoldToConfirmProps {
  label: React.ReactNode;
  /** Short instruction, also the accessible description of the button. */
  holdLabel: string;
  confirmTitle: string;
  confirmText: string;
  confirmButtonLabel?: string;
  onConfirm: () => void;
  disabled?: boolean;
  holdMs?: number;
  className?: string;
}

export function HoldToConfirm({
  label,
  holdLabel,
  confirmTitle,
  confirmText,
  confirmButtonLabel = "Conferma invio",
  onConfirm,
  disabled = false,
  holdMs = 1200,
  className = "",
}: HoldToConfirmProps) {
  const [holding, setHolding] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [hint, setHint] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const descId = useId();
  const titleId = useId();

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  }, []);

  const start = useCallback(() => {
    if (disabled || timer.current) return;
    setHolding(true);
    setHint(false);
    timer.current = setTimeout(() => {
      timer.current = null;
      setHolding(false);
      setConfirmed(true);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate?.(30);
        } catch {
          /* not supported */
        }
      }
      onConfirm();
    }, holdMs);
  }, [disabled, holdMs, onConfirm]);

  useEffect(() => () => cancel(), [cancel]);
  useEffect(() => {
    if (!confirmed) return;
    const id = setTimeout(() => setConfirmed(false), 1500);
    return () => clearTimeout(id);
  }, [confirmed]);

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        className={`firma-hold ${className}`}
        data-holding={holding}
        data-confirmed={confirmed}
        disabled={disabled}
        aria-describedby={descId}
        style={{ ["--firma-hold-ms" as string]: `${holdMs}ms` }}
        onPointerDown={(e) => {
          if (e.button !== undefined && e.button !== 0) return;
          start();
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            if (!e.repeat) start();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") cancel();
        }}
        onClick={() => {
          // A quick click never sends: it explains the gesture.
          if (!timer.current) setHint(true);
        }}
      >
        <span className="firma-hold__fill" aria-hidden="true" />
        {label}
      </button>
      <p id={descId} className="font-body text-xs text-bs-cream/60" aria-live="polite">
        {hint ? `${holdLabel}.` : holdLabel}
      </p>
      <button
        type="button"
        className="firma-hold__alt"
        disabled={disabled}
        onClick={() => setDialogOpen(true)}
      >
        Oppure conferma con una finestra
      </button>
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} ariaLabelledBy={titleId}>
        <div className="flex flex-col gap-4 p-6 text-bs-cream">
          <h2 id={titleId} className="font-[family-name:var(--font-brand)] text-lg">
            {confirmTitle}
          </h2>
          <p className="font-body text-sm text-bs-cream/80">{confirmText}</p>
          <div className="flex gap-3 justify-end">
            <button
              type="button"
              className="px-4 py-2 rounded-full border border-bs-cream/30 font-body text-sm"
              onClick={() => setDialogOpen(false)}
            >
              Annulla
            </button>
            <button
              type="button"
              className="px-4 py-2 rounded-full bg-bs-burgundy text-bs-cream font-[family-name:var(--font-brand)] text-sm"
              onClick={() => {
                setDialogOpen(false);
                onConfirm();
              }}
            >
              {confirmButtonLabel}
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
