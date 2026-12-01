import { useState, useEffect, useCallback } from "react";
import { basePath } from "@/lib/base-path";
import { jobStore } from "@/components/firma/job-store";

const SEND_JOB = "newsletter-send";

const FIXED_TEST_EMAIL = "the.blacksheep.night@gmail.com";

export function useEmailSender() {
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [subscriberCount, setSubscriberCount] = useState<number | null>(null);
  const [showSchedule, setShowSchedule] = useState(false);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("18:00");
  const [deliveryTarget, setDeliveryTarget] = useState<"all" | "fixed" | "custom">("all");
  const [customTargetEmail, setCustomTargetEmail] = useState("");
  /** Firma F3: the last successful send to everyone (drives the paper plane and the toast). */
  const [lastSend, setLastSend] = useState<{ id: number; sent: number; total: number } | null>(
    null,
  );

  const resolvedSingleTargetEmail =
    deliveryTarget === "fixed"
      ? FIXED_TEST_EMAIL
      : deliveryTarget === "custom"
        ? customTargetEmail.trim()
        : "";
  const isCustomTargetEmailValid =
    deliveryTarget !== "custom" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customTargetEmail.trim());

  // Load subscriber count
  useEffect(() => {
    fetch(`${basePath}/api/admin/subscribers`)
      .then((r) => r.json())
      .then((data) => {
        if (data && typeof data === "object") {
          const confirmedCount = Number(
            (data as { statusCounts?: { confirmed?: number } }).statusCounts?.confirmed,
          );

          if (Number.isFinite(confirmedCount)) {
            setSubscriberCount(confirmedCount);
            return;
          }

          if (Array.isArray((data as { subscribers?: Array<{ status?: string }> }).subscribers)) {
            const confirmed = (
              data as { subscribers: Array<{ status?: string }> }
            ).subscribers.filter((s) => s.status === "confirmed").length;
            setSubscriberCount(confirmed);
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (deliveryTarget !== "all" && showSchedule) {
      setShowSchedule(false);
    }
  }, [deliveryTarget, showSchedule]);

  const clearResult = useCallback(() => setResult(null), []);

  const flashResult = useCallback((msg: string, duration = 2000) => {
    setResult(msg);
    setTimeout(() => setResult(null), duration);
  }, []);

  const handleSend = useCallback(
    async (
      subject: string,
      html: string,
      onSuccess: () => void,
      /** `confirmed`: the user already confirmed with the hold-to-send gesture (F2). */
      options: { confirmed?: boolean } = {},
    ) => {
      if (!subject.trim()) return;

      if (deliveryTarget === "custom" && !isCustomTargetEmailValid) {
        setResult("Errore: inserisci un indirizzo email valido.");
        return;
      }

      const confirmationMessage =
        deliveryTarget === "all"
          ? `Stai per inviare la newsletter "${subject}" a ${subscriberCount ?? "tutti gli"} iscritti confermati. Confermi?`
          : `Stai per inviare la newsletter "${subject}" solo a ${resolvedSingleTargetEmail}. Confermi?`;

      const confirmed = options.confirmed === true || window.confirm(confirmationMessage);
      if (!confirmed) return;

      setSending(true);
      setResult(null);
      setLastSend(null);
      jobStore.start({
        id: SEND_JOB,
        label: "Invio newsletter",
        detail: deliveryTarget === "all" ? "in corso" : "invio di prova",
      });

      const payload = {
        subject,
        html,
        deliveryMode: deliveryTarget === "all" ? "all" : "single",
        targetEmail: deliveryTarget === "all" ? undefined : resolvedSingleTargetEmail,
      };

      try {
        const res = await fetch(`${basePath}/api/admin/send`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();

        if (!res.ok) {
          setResult(`Errore: ${data.error}`);
          jobStore.finish(SEND_JOB, { status: "error", detail: "errore" });
        } else if (payload.deliveryMode === "single") {
          setResult(`Inviata a ${resolvedSingleTargetEmail}.`);
          jobStore.finish(SEND_JOB, { status: "done", detail: "prova inviata" });
          onSuccess();
        } else {
          const { sent, total, status } = data as {
            sent: number;
            total: number;
            status?: "complete" | "partial";
          };
          jobStore.finish(SEND_JOB, {
            status: status === "partial" ? "error" : "done",
            detail: `${sent}/${total}`,
          });
          if (status !== "partial") setLastSend({ id: Date.now(), sent, total });
          if (status === "partial") {
            const missing = Math.max(0, total - sent);
            setResult(
              `Inviata a ${sent}/${total}. ${missing} ancora da inviare — clicca "Riprendi" nello storico per continuare.`,
            );
          } else {
            setResult(`Inviata a ${sent}/${total} iscritti.`);
          }
          onSuccess();
        }
      } catch {
        setResult("Errore di rete.");
        jobStore.finish(SEND_JOB, { status: "error", detail: "errore di rete" });
      } finally {
        setSending(false);
      }
    },
    [deliveryTarget, isCustomTargetEmailValid, resolvedSingleTargetEmail, subscriberCount],
  );

  const handleSchedule = useCallback(
    async (subject: string, html: string, onSuccess: () => void) => {
      if (!subject.trim()) return;
      if (!scheduleDate || !scheduleTime) {
        setResult("Errore: seleziona data e ora.");
        return;
      }

      const scheduledAt = new Date(`${scheduleDate}T${scheduleTime}:00`).toISOString();
      const confirmed = window.confirm(
        `Programmare l'invio per il ${scheduleDate} alle ${scheduleTime}?`,
      );
      if (!confirmed) return;

      setSending(true);
      setResult(null);

      try {
        const res = await fetch(`${basePath}/api/admin/schedule`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subject, html, scheduledAt }),
        });
        const data = await res.json();

        if (!res.ok) {
          setResult(`Errore: ${data.error}`);
        } else {
          setResult(`Newsletter programmata per ${scheduleDate} alle ${scheduleTime}.`);
          onSuccess();
        }
      } catch {
        setResult("Errore di rete.");
      } finally {
        setSending(false);
      }
    },
    [scheduleDate, scheduleTime],
  );

  return {
    sending,
    result,
    lastSend,
    setResult,
    clearResult,
    flashResult,
    subscriberCount,
    showSchedule,
    setShowSchedule,
    scheduleDate,
    setScheduleDate,
    scheduleTime,
    setScheduleTime,
    deliveryTarget,
    setDeliveryTarget,
    customTargetEmail,
    setCustomTargetEmail,
    fixedTestEmail: FIXED_TEST_EMAIL,
    canSendToCurrentTarget: isCustomTargetEmailValid,
    handleSend,
    handleSchedule,
  };
}
