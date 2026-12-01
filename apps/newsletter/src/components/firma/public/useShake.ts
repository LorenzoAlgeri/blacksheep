"use client";

import { useCallback, useState } from "react";

/**
 * B10 — a field that shakes once when an error lands on it.
 *
 * `trigger` identifies one error occurrence (e.g. `${submitCount}:${message}`):
 * a new non-null value starts the shake, `onAnimationEnd` clears the class so
 * the next attempt can shake again. Never re-key the input: the typed value
 * must stay. Under reduced motion `firma.css` drops the animation (and with
 * it the animationend event), which is harmless: the class just stays put.
 */
export function useShake(trigger: string | null) {
  const [state, setState] = useState({ trigger, active: false });

  // Adjust state while rendering when the trigger changes (no effect, no
  // extra paint): React's "storing information from previous renders".
  if (state.trigger !== trigger) {
    setState({ trigger, active: trigger !== null });
  }

  const onAnimationEnd = useCallback(() => {
    setState((s) => (s.active ? { ...s, active: false } : s));
  }, []);

  return { shakeClass: state.active ? "firma-shake" : "", onAnimationEnd };
}
