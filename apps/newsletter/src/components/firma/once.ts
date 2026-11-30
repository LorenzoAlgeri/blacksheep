import { useSyncExternalStore } from "react";

/**
 * "Once" guard for signature moments: the logo draws once per session,
 * the confetti once per confirmation, the plane once per send.
 * Storage failures (private mode, blocked site data) fall back to "yes,
 * play it" — never to a crash.
 */
export function claimOnce(key: string, scope: "session" | "local" = "session"): boolean {
  const storageKey = `firma:once:${key}`;
  try {
    const storage = scope === "local" ? window.localStorage : window.sessionStorage;
    if (storage.getItem(storageKey)) return false;
    storage.setItem(storageKey, "1");
    return true;
  } catch {
    return true;
  }
}

/** True when the user asked the OS to reduce motion. Safe on the server. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener?.("change", callback);
  return () => query.removeEventListener?.("change", callback);
}

/** React hook form of prefersReducedMotion(), updates when the setting changes. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
}
