"use client";

/**
 * B1 — one toast for every outcome message. Stack at the bottom, leaves
 * sliding down, polite live region. "Annulla" only where the action can
 * really be undone (callers decide; e-mail sends never pass an action).
 *
 * References: pixlpin.com/d/dismissible-toasts,
 * pixlpin.com/d/animated-toast-notification-stack-interaction.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { FirmaIcon, type FirmaIconName } from "./icons";

export type ToastTone = "info" | "success" | "error";

export interface ToastOptions {
  message: string;
  tone?: ToastTone;
  /** Milliseconds before auto-dismiss. Default 5000; 8000 when there is an action. */
  duration?: number;
  action?: { label: string; onAction: () => void };
}

interface ToastItem extends Required<Pick<ToastOptions, "message" | "tone">> {
  id: number;
  action?: ToastOptions["action"];
  leaving: boolean;
}

interface ToastApi {
  show: (options: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const noop: ToastApi = { show: () => -1, dismiss: () => {} };
const ToastContext = createContext<ToastApi>(noop);

const ICONS: Record<ToastTone, FirmaIconName> = {
  info: "info",
  success: "check",
  error: "alert",
};

/** Exit animation length (matches --bs-duration-quick). */
const LEAVE_MS = 200;
const MAX_VISIBLE = 4;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const remove = useCallback((id: number) => {
    setItems((list) => list.filter((t) => t.id !== id));
    timers.current.delete(id);
  }, []);

  const dismiss = useCallback(
    (id: number) => {
      const timer = timers.current.get(id);
      if (timer) clearTimeout(timer);
      setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (reduced || process.env.NODE_ENV === "test") {
        remove(id);
      } else {
        timers.current.set(
          id,
          setTimeout(() => remove(id), LEAVE_MS),
        );
      }
    },
    [remove],
  );

  const show = useCallback(
    (options: ToastOptions) => {
      const id = nextId.current++;
      const item: ToastItem = {
        id,
        message: options.message,
        tone: options.tone ?? "info",
        action: options.action,
        leaving: false,
      };
      setItems((list) => [...list, item].slice(-MAX_VISIBLE));
      const duration = options.duration ?? (options.action ? 8000 : 5000);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), duration),
      );
      return id;
    },
    [dismiss],
  );

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <section className="firma-toasts" aria-label="Notifiche" aria-live="polite" role="region">
        {items.map((t) => (
          <div
            key={t.id}
            className="firma-toast"
            data-tone={t.tone}
            data-leaving={t.leaving}
            role={t.tone === "error" ? "alert" : "status"}
          >
            <FirmaIcon name={ICONS[t.tone]} size={18} className="firma-toast__icon" />
            <p className="firma-toast__message">{t.message}</p>
            {t.action && (
              <button
                type="button"
                className="firma-toast__action"
                onClick={() => {
                  t.action?.onAction();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
            <button
              type="button"
              className="firma-toast__close"
              aria-label="Chiudi notifica"
              onClick={() => dismiss(t.id)}
            >
              <FirmaIcon name="close" size={14} />
            </button>
          </div>
        ))}
      </section>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  return useContext(ToastContext);
}
