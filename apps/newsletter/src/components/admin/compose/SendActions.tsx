"use client";

/**
 * The send area of the compose page, with the firma:
 * - F2 "tieni premuto per inviare" for the irreversible send to everyone;
 * - B2 three-state buttons for the test send and the schedule.
 */
import { Clock, Send } from "lucide-react";
import { AsyncButton } from "@/components/firma/AsyncButton";
import { HoldToConfirm } from "@/components/firma/HoldToConfirm";

const formatter = new Intl.NumberFormat("it-IT", { useGrouping: "always" });

const primary =
  "w-full flex items-center justify-center gap-2 bg-bs-cream text-bs-black font-[family-name:var(--font-brand)] text-sm tracking-[0.15em] py-3.5 rounded hover:bg-bs-cream/90 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer";

interface SendActionsProps {
  deliveryTarget: "all" | "fixed" | "custom";
  sending: boolean;
  canSend: boolean;
  showSchedule: boolean;
  canSchedule: boolean;
  subscriberCount: number | null;
  /** `confirmed` is true when the hold gesture (or its dialog) already confirmed. */
  onSend: (confirmed: boolean) => void;
  onSchedule: () => void;
}

export function SendActions({
  deliveryTarget,
  sending,
  canSend,
  showSchedule,
  canSchedule,
  subscriberCount,
  onSend,
  onSchedule,
}: SendActionsProps) {
  if (showSchedule) {
    return (
      <AsyncButton
        state={sending ? "pending" : "idle"}
        labels={{
          idle: (
            <>
              <Clock size={16} aria-hidden="true" />
              PROGRAMMA
            </>
          ),
          pending: "PROGRAMMO...",
        }}
        onClick={onSchedule}
        disabled={!canSchedule}
        className={primary}
      />
    );
  }

  if (deliveryTarget === "all") {
    const who =
      subscriberCount === null
        ? "tutti gli iscritti"
        : `${formatter.format(subscriberCount)} iscritti`;
    return (
      <HoldToConfirm
        label={
          <span className="inline-flex items-center gap-2">
            <Send size={16} aria-hidden="true" />
            {sending ? "INVIO IN CORSO..." : "INVIA NEWSLETTER"}
          </span>
        }
        holdLabel={`Tieni premuto per inviare a ${who}`}
        confirmTitle="Inviare a tutti?"
        confirmText={`La newsletter parte subito per ${who} confermati. L'invio non si può annullare.`}
        onConfirm={() => onSend(true)}
        disabled={sending || !canSend}
        className={primary}
      />
    );
  }

  return (
    <AsyncButton
      state={sending ? "pending" : "idle"}
      labels={{
        idle: (
          <>
            <Send size={16} aria-hidden="true" />
            INVIA TEST NEWSLETTER
          </>
        ),
        pending: "INVIO IN CORSO...",
      }}
      onClick={() => onSend(false)}
      disabled={!canSend}
      className={primary}
    />
  );
}
