"use client";

import { useState, useCallback } from "react";
import { basePath } from "@/lib/base-path";
import type { Gender } from "@/lib/validations";

/**
 * The steps that hold a form the guest fills in. While a call is pending or
 * after it fails, the state remembers which step it came from, so the UI keeps
 * that same dialog mounted with everything typed in it (roadmap: "Il form
 * evento riappare vuoto dopo ogni errore").
 */
export type RegistrationStep =
  | { kind: "idle" }
  | { kind: "no_subscriber" }
  | { kind: "gender_required"; email: string; emailConfirmation: string }
  | { kind: "phone_required"; email: string; emailConfirmation: string };

export type RegistrationState =
  | RegistrationStep
  | { kind: "submitting"; from: RegistrationStep }
  | {
      kind: "registered";
      eventTitle: string;
      eventDate: string;
      guestName?: string | null;
      passUrl?: string | null;
    }
  | { kind: "pending_subscriber"; email: string }
  | { kind: "already_registered"; eventTitle: string; eventDate: string }
  | { kind: "pending_confirmation" }
  | { kind: "error"; message: string; from: RegistrationStep };

const FALLBACK_ERROR = "Qualcosa non ha funzionato. Riprova tra qualche secondo.";

/** The step the guest is on, also while a call is pending or after it failed. */
export function currentStep(state: RegistrationState): RegistrationStep | null {
  if (state.kind === "submitting" || state.kind === "error") return state.from;
  if (
    state.kind === "idle" ||
    state.kind === "no_subscriber" ||
    state.kind === "gender_required" ||
    state.kind === "phone_required"
  ) {
    return state;
  }
  return null;
}

interface UseEventRegistrationReturn {
  state: RegistrationState;
  isSubmitting: boolean;
  register: (email: string, emailConfirmation: string) => Promise<void>;
  registerAndSubscribe: (
    email: string,
    name: string | undefined,
    gender: Gender,
    phone: string,
    instagram: string | undefined,
  ) => Promise<void>;
  submitGender: (gender: Gender) => Promise<void>;
  /** Answers a `phone_required` response by replaying the registration with the number. */
  submitPhone: (phone: string, instagram: string | undefined) => Promise<void>;
  dismiss: () => void;
}

export function useEventRegistration(eventId: string): UseEventRegistrationReturn {
  const [state, setState] = useState<RegistrationState>({ kind: "idle" });

  const register = useCallback(
    async (email: string, emailConfirmation: string) => {
      if (state.kind === "submitting") return;

      const from: RegistrationStep = { kind: "idle" };
      setState({ kind: "submitting", from });
      try {
        const res = await fetch(`${basePath}/api/events/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId, email, emailConfirmation }),
        });

        const json = await res.json();

        if (!res.ok) {
          setState({ kind: "error", message: json.error ?? FALLBACK_ERROR, from });
          return;
        }

        switch (json.status) {
          case "registered":
            setState({
              kind: "registered",
              eventTitle: json.eventTitle,
              eventDate: json.eventDate,
              guestName: json.guestName ?? null,
              passUrl: json.passUrl ?? null,
            });
            break;
          case "pending_subscriber":
            setState({ kind: "pending_subscriber", email });
            break;
          case "already_registered":
            setState({
              kind: "already_registered",
              eventTitle: json.eventTitle,
              eventDate: json.eventDate,
            });
            break;
          case "no_subscriber":
            setState({ kind: "no_subscriber" });
            break;
          case "gender_required":
            setState({ kind: "gender_required", email, emailConfirmation });
            break;
          case "phone_required":
            setState({ kind: "phone_required", email, emailConfirmation });
            break;
          default:
            setState({ kind: "error", message: "Risposta non riconosciuta.", from });
        }
      } catch {
        setState({ kind: "error", message: FALLBACK_ERROR, from });
      }
    },
    [eventId, state.kind],
  );

  const submitPhone = useCallback(
    async (phone: string, instagram: string | undefined) => {
      const from = currentStep(state);
      if (state.kind === "submitting" || from?.kind !== "phone_required") return;

      const { email, emailConfirmation } = from;
      setState({ kind: "submitting", from });
      try {
        const res = await fetch(`${basePath}/api/events/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId, email, emailConfirmation, phone, instagram }),
        });

        const json = await res.json();

        if (!res.ok) {
          setState({ kind: "error", message: json.error ?? FALLBACK_ERROR, from });
          return;
        }

        switch (json.status) {
          case "registered":
            setState({
              kind: "registered",
              eventTitle: json.eventTitle,
              eventDate: json.eventDate,
              guestName: json.guestName ?? null,
              passUrl: json.passUrl ?? null,
            });
            break;
          case "already_registered":
            setState({
              kind: "already_registered",
              eventTitle: json.eventTitle,
              eventDate: json.eventDate,
            });
            break;
          default:
            setState({ kind: "error", message: "Risposta non riconosciuta.", from });
        }
      } catch {
        setState({ kind: "error", message: FALLBACK_ERROR, from });
      }
    },
    [eventId, state],
  );

  const submitGender = useCallback(
    async (gender: Gender) => {
      const from = currentStep(state);
      if (state.kind === "submitting" || from?.kind !== "gender_required") return;

      const { email, emailConfirmation } = from;
      setState({ kind: "submitting", from });
      try {
        const res = await fetch(`${basePath}/api/events/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId, email, emailConfirmation, gender }),
        });

        const json = await res.json();

        if (!res.ok) {
          setState({ kind: "error", message: json.error ?? FALLBACK_ERROR, from });
          return;
        }

        switch (json.status) {
          case "registered":
            setState({
              kind: "registered",
              eventTitle: json.eventTitle,
              eventDate: json.eventDate,
              guestName: json.guestName ?? null,
              passUrl: json.passUrl ?? null,
            });
            break;
          case "already_registered":
            setState({
              kind: "already_registered",
              eventTitle: json.eventTitle,
              eventDate: json.eventDate,
            });
            break;
          case "phone_required":
            // The server saved the gender and now needs a number. Same state the
            // first call lands in, so the phone dialog takes over.
            setState({ kind: "phone_required", email, emailConfirmation });
            break;
          default:
            setState({ kind: "error", message: "Risposta non riconosciuta.", from });
        }
      } catch {
        setState({ kind: "error", message: FALLBACK_ERROR, from });
      }
    },
    [eventId, state],
  );

  const registerAndSubscribe = useCallback(
    async (
      email: string,
      name: string | undefined,
      gender: Gender,
      phone: string,
      instagram: string | undefined,
    ) => {
      if (state.kind === "submitting") return;

      const from: RegistrationStep = { kind: "no_subscriber" };
      setState({ kind: "submitting", from });
      try {
        const res = await fetch(`${basePath}/api/events/register-and-subscribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId,
            email,
            name,
            gender,
            phone,
            instagram,
            consentVersion: "v1.0",
          }),
        });

        const json = await res.json();

        if (!res.ok) {
          setState({ kind: "error", message: json.error ?? FALLBACK_ERROR, from });
          return;
        }

        switch (json.status) {
          case "pending_confirmation":
            setState({ kind: "pending_confirmation" });
            break;
          case "registered":
            setState({
              kind: "registered",
              eventTitle: json.eventTitle,
              eventDate: json.eventDate,
              guestName: json.guestName ?? null,
              passUrl: json.passUrl ?? null,
            });
            break;
          case "already_registered":
            setState({
              kind: "already_registered",
              eventTitle: json.eventTitle,
              eventDate: json.eventDate,
            });
            break;
          case "no_subscriber":
            setState({ kind: "no_subscriber" });
            break;
          case "gender_required":
            setState({ kind: "gender_required", email, emailConfirmation: email });
            break;
          default:
            setState({ kind: "error", message: "Risposta non riconosciuta.", from });
        }
      } catch {
        setState({ kind: "error", message: FALLBACK_ERROR, from });
      }
    },
    [eventId, state.kind],
  );

  const dismiss = useCallback(() => {
    setState({ kind: "idle" });
  }, []);

  return {
    state,
    isSubmitting: state.kind === "submitting",
    register,
    registerAndSubscribe,
    submitGender,
    submitPhone,
    dismiss,
  };
}
