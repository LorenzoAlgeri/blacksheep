"use client";

import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { validateEmail, type EmailValidation } from "@/lib/email-validation";
import { AsyncButton } from "@/components/firma/AsyncButton";
import { useShake } from "@/components/firma/public/useShake";

const formSchema = z
  .object({
    email: z.email("Inserisci un'email valida"),
    emailConfirmation: z.email("Inserisci un'email valida"),
    website: z.string().optional(),
  })
  .refine((d) => d.email.toLowerCase() === d.emailConfirmation.toLowerCase(), {
    message: "Le email non coincidono",
    path: ["emailConfirmation"],
  });

type FormData = z.infer<typeof formSchema>;

interface EventRegistrationFormProps {
  onSubmit: (email: string, emailConfirmation: string) => void;
  isSubmitting: boolean;
  error: string | null;
}

type Suggestion = Extract<EmailValidation, { kind: "suggestion" }>;
type DisposableResult = Extract<EmailValidation, { kind: "disposable" }>;

export function EventRegistrationForm({
  onSubmit,
  isSubmitting,
  error,
}: EventRegistrationFormProps) {
  const emailErrorId = useId();
  const confirmErrorId = useId();
  const serverErrorId = useId();

  const [emailSuggestion, setEmailSuggestion] = useState<Suggestion | null>(null);
  const [confirmSuggestion, setConfirmSuggestion] = useState<Suggestion | null>(null);
  const [emailDisposable, setEmailDisposable] = useState<DisposableResult | null>(null);
  const [confirmDisposable, setConfirmDisposable] = useState<DisposableResult | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, submitCount },
  } = useForm<FormData>({ resolver: zodResolver(formSchema), mode: "onBlur" });

  // B10: the field with the error shakes once per submit attempt; the
  // values stay where they are (react-hook-form keeps them).
  const emailShake = useShake(
    errors.email?.message ? `${submitCount}:${errors.email.message}` : null,
  );
  const confirmShake = useShake(
    errors.emailConfirmation?.message ? `${submitCount}:${errors.emailConfirmation.message}` : null,
  );

  function onValid(data: FormData) {
    // Hard block: disposable email detected
    if (emailDisposable || confirmDisposable) return;
    onSubmit(data.email, data.emailConfirmation);
  }

  function handleEmailBlur(e: React.FocusEvent<HTMLInputElement>) {
    const result = validateEmail(e.target.value);
    setEmailSuggestion(result.kind === "suggestion" ? result : null);
    setEmailDisposable(result.kind === "disposable" ? result : null);
  }

  function handleConfirmBlur(e: React.FocusEvent<HTMLInputElement>) {
    const result = validateEmail(e.target.value);
    setConfirmSuggestion(result.kind === "suggestion" ? result : null);
    setConfirmDisposable(result.kind === "disposable" ? result : null);
  }

  const emailReg = register("email");
  const confirmReg = register("emailConfirmation");

  return (
    <form onSubmit={handleSubmit(onValid)} className="flex flex-col gap-4" noValidate>
      {/* Honeypot */}
      <div className="absolute opacity-0 h-0 overflow-hidden" aria-hidden="true">
        <label htmlFor="reg-website">Website</label>
        <input
          id="reg-website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...register("website")}
        />
      </div>

      <div>
        <label
          htmlFor="reg-email"
          className="block font-[family-name:var(--font-brand)] text-[10px] uppercase tracking-[0.3em] text-bs-cream/50 mb-2"
        >
          Email
        </label>
        <input
          id="reg-email"
          type="email"
          autoComplete="email"
          placeholder="La tua email"
          aria-invalid={!!errors.email || !!emailDisposable}
          aria-describedby={errors.email || emailDisposable ? emailErrorId : undefined}
          className={`w-full bg-transparent border-b border-bs-cream/15 px-0 py-2 font-body text-sm text-bs-cream placeholder:text-bs-cream/25 focus:outline-none focus:border-bs-cream/40 transition-colors ${emailShake.shakeClass}`}
          onAnimationEnd={emailShake.onAnimationEnd}
          {...emailReg}
          onBlur={(e) => {
            emailReg.onBlur(e);
            handleEmailBlur(e);
          }}
        />
        {emailDisposable && (
          <p id={emailErrorId} role="alert" className="mt-1 font-body text-xs text-bs-burgundy">
            Per cortesia usa un&apos;email personale (Gmail, Outlook, ecc.)
          </p>
        )}
        {errors.email && !emailDisposable && (
          <p id={emailErrorId} role="alert" className="mt-1 font-body text-xs text-bs-burgundy">
            {errors.email.message}
          </p>
        )}
        {emailSuggestion && !errors.email && !emailDisposable && (
          <div role="status" aria-live="polite" className="mt-2 font-body text-xs text-amber-300">
            Forse intendevi <strong>{emailSuggestion.suggested}</strong>?{" "}
            <button
              type="button"
              className="underline"
              onClick={() => {
                setValue("email", emailSuggestion.suggested, { shouldValidate: true });
                setEmailSuggestion(null);
              }}
            >
              Correggi
            </button>
          </div>
        )}
      </div>

      <div>
        <label
          htmlFor="reg-email-confirm"
          className="block font-[family-name:var(--font-brand)] text-[10px] uppercase tracking-[0.3em] text-bs-cream/50 mb-2"
        >
          Conferma email
        </label>
        <input
          id="reg-email-confirm"
          type="email"
          autoComplete="email"
          placeholder="Ripeti la tua email"
          aria-invalid={!!errors.emailConfirmation || !!confirmDisposable}
          aria-describedby={
            errors.emailConfirmation || confirmDisposable ? confirmErrorId : undefined
          }
          className={`w-full bg-transparent border-b border-bs-cream/15 px-0 py-2 font-body text-sm text-bs-cream placeholder:text-bs-cream/25 focus:outline-none focus:border-bs-cream/40 transition-colors ${confirmShake.shakeClass}`}
          onAnimationEnd={confirmShake.onAnimationEnd}
          {...confirmReg}
          onBlur={(e) => {
            confirmReg.onBlur(e);
            handleConfirmBlur(e);
          }}
        />
        {confirmDisposable && (
          <p id={confirmErrorId} role="alert" className="mt-1 font-body text-xs text-bs-burgundy">
            Per cortesia usa un&apos;email personale (Gmail, Outlook, ecc.)
          </p>
        )}
        {errors.emailConfirmation && !confirmDisposable && (
          <p id={confirmErrorId} role="alert" className="mt-1 font-body text-xs text-bs-burgundy">
            {errors.emailConfirmation.message}
          </p>
        )}
        {confirmSuggestion && !errors.emailConfirmation && !confirmDisposable && (
          <div role="status" aria-live="polite" className="mt-2 font-body text-xs text-amber-300">
            Forse intendevi <strong>{confirmSuggestion.suggested}</strong>?{" "}
            <button
              type="button"
              className="underline"
              onClick={() => {
                setValue("emailConfirmation", confirmSuggestion.suggested, {
                  shouldValidate: true,
                });
                setConfirmSuggestion(null);
              }}
            >
              Correggi
            </button>
          </div>
        )}
      </div>

      {error && (
        <p id={serverErrorId} role="alert" className="font-body text-xs text-bs-burgundy">
          {error}
        </p>
      )}

      <AsyncButton
        type="submit"
        state={isSubmitting ? "pending" : "idle"}
        labels={{ idle: "Entra in lista", pending: "Invio in corso..." }}
        className="min-h-[44px] px-6 py-3 bg-bs-cream text-[#0a0a0a] font-[family-name:var(--font-brand)] text-xs uppercase tracking-[0.2em] rounded-md hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed mt-2"
      />
    </form>
  );
}
