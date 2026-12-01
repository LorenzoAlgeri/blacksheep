"use client";

import { useId, useRef, useState } from "react";
import { basePath } from "@/lib/base-path";
import { normalizePhone, normalizeInstagramHandle } from "@/lib/contact-fields";
import { AsyncButton } from "@/components/firma/AsyncButton";
import { FirmaIcon } from "@/components/firma/icons";
import { useShake } from "@/components/firma/public/useShake";

/**
 * Shown right after double opt-in.
 *
 * This is the one moment where asking for a phone number is not friction: the
 * person has just clicked a link to be here, and the signup form deliberately
 * left the field optional. Nothing here is required — the subscription is
 * already complete either way.
 */

type Props = {
  token: string;
};

export function CompleteProfile({ token }: Props) {
  const phoneFieldId = useId();
  const instagramFieldId = useId();

  const [phone, setPhone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // B15: what was saved, shown in place of the fields, one row at a time.
  const [saved, setSaved] = useState<{ phone?: string; instagram?: string } | null>(null);
  const [lockedHeight, setLockedHeight] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const phoneShake = useShake(error && error.startsWith("Numero") ? `${attempt}:${error}` : null);
  const instagramShake = useShake(
    error && error.startsWith("Handle") ? `${attempt}:${error}` : null,
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    setAttempt((n) => n + 1);
    const hasPhone = phone.trim().length > 0;
    const hasInstagram = instagram.trim().length > 0;
    if (!hasPhone && !hasInstagram) return;

    let normalizedPhone: string | undefined;
    if (hasPhone) {
      const value = normalizePhone(phone);
      if (!value) {
        setError("Numero di telefono non valido");
        return;
      }
      normalizedPhone = value;
    }

    let normalizedInstagram: string | undefined;
    if (hasInstagram) {
      const value = normalizeInstagramHandle(instagram);
      if (!value) {
        setError("Handle Instagram non valido");
        return;
      }
      normalizedInstagram = value;
    }

    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`${basePath}/api/subscribers/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, phone: normalizedPhone, instagram: normalizedInstagram }),
      });
      if (!res.ok) {
        setError("Non è stato possibile salvare. Riprova.");
        return;
      }
      // Keep the block as tall as the form was: nothing below it moves.
      setLockedHeight(formRef.current?.offsetHeight ?? null);
      setSaved({
        phone: normalizedPhone,
        instagram: normalizedInstagram && `@${normalizedInstagram}`,
      });
    } catch {
      setError("Errore di rete. Riprova.");
    } finally {
      setSaving(false);
    }
  }

  const fieldClass =
    "w-full bg-transparent border-b border-bs-cream/20 px-0 py-2 text-center font-body text-sm text-bs-cream placeholder:text-bs-cream/25 focus:border-bs-cream/50 focus:outline-none transition-colors";

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="mt-10 flex w-full max-w-xs flex-col gap-4"
      style={lockedHeight ? { minHeight: lockedHeight } : undefined}
      noValidate
    >
      <p className="font-body text-xs leading-relaxed text-bs-cream/40 [text-wrap:pretty]">
        Vuoi lasciarci un numero? Lo usiamo solo per avvisarti se qualcosa cambia la sera stessa.
      </p>

      {saved ? (
        <div role="status" aria-live="polite" className="flex flex-col gap-4">
          {[
            saved.phone ? { key: "phone", label: "Telefono", value: saved.phone } : null,
            saved.instagram
              ? { key: "instagram", label: "Instagram", value: saved.instagram }
              : null,
          ]
            .filter((row): row is { key: string; label: string; value: string } => row !== null)
            .map((row, i) => (
              <div
                key={row.key}
                data-field={row.key}
                className="bs-confirm-row flex items-center justify-center gap-2 border-b border-bs-cream/10 py-2"
                style={{ "--row-i": i } as React.CSSProperties}
              >
                <span className="bs-confirm-row__check" aria-hidden="true">
                  <FirmaIcon name="check" size={14} />
                </span>
                <span className="sr-only">{row.label}:</span>
                <span className="font-body text-sm text-bs-cream">{row.value}</span>
              </div>
            ))}
          <p className="font-body text-sm text-bs-cream/60 [text-wrap:pretty]">
            Salvato, grazie. Ci sentiamo prima della prossima data.
          </p>
        </div>
      ) : (
        <>
          <div>
            <label htmlFor={phoneFieldId} className="sr-only">
              Telefono
            </label>
            <input
              id={phoneFieldId}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="Telefono"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setError(null);
              }}
              aria-invalid={!!error && error.startsWith("Numero")}
              className={`${fieldClass} ${phoneShake.shakeClass}`}
              onAnimationEnd={phoneShake.onAnimationEnd}
            />
          </div>

          <div>
            <label htmlFor={instagramFieldId} className="sr-only">
              Instagram
            </label>
            <input
              id={instagramFieldId}
              type="text"
              autoComplete="off"
              placeholder="Instagram"
              value={instagram}
              onChange={(e) => {
                setInstagram(e.target.value);
                setError(null);
              }}
              aria-invalid={!!error && error.startsWith("Handle")}
              className={`${fieldClass} ${instagramShake.shakeClass}`}
              onAnimationEnd={instagramShake.onAnimationEnd}
            />
          </div>

          {error && (
            <p role="alert" className="font-body text-xs text-bs-burgundy">
              {error}
            </p>
          )}

          <AsyncButton
            type="submit"
            state={saving ? "pending" : "idle"}
            labels={{ idle: "Salva", pending: "Salvo..." }}
            className="min-h-[44px] rounded-md bg-bs-cream px-6 font-[family-name:var(--font-brand)] text-xs uppercase tracking-[0.15em] text-[#0a0a0a] transition-opacity hover:opacity-90 disabled:opacity-50"
          />
        </>
      )}
    </form>
  );
}
