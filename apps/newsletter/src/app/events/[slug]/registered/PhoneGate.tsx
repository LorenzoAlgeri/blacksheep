"use client";

import { useId, useState } from "react";
import { basePath } from "@/lib/base-path";
import { PassDownload } from "./PassDownload";
import { normalizePhone, normalizeInstagramHandle } from "@/lib/contact-fields";

interface PhoneGateProps {
  token: string;
  eventSlug: string;
}

/**
 * Landing-page counterpart of PhoneRequiredDialog: shown when someone clicks
 * the one-click link in a newsletter and has no phone number on file yet.
 * Posts back to the same endpoint the link points at.
 */
export function PhoneGate({ token, eventSlug }: PhoneGateProps) {
  const phoneFieldId = useId();
  const instagramFieldId = useId();

  const [phone, setPhone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<"ok" | "already" | "error" | null>(null);
  const [passUrl, setPassUrl] = useState<string | null>(null);

  async function handleSubmit() {
    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone) {
      setError(
        phone.trim() ? "Numero di telefono non valido" : "Inserisci il tuo numero per continuare",
      );
      return;
    }

    let normalizedInstagram: string | undefined;
    if (instagram.trim()) {
      const handle = normalizeInstagramHandle(instagram);
      if (!handle) {
        setError("Handle Instagram non valido");
        return;
      }
      normalizedInstagram = handle;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${basePath}/api/events/register-from-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          event_slug: eventSlug,
          phone: normalizedPhone,
          instagram: normalizedInstagram,
        }),
      });
      const data = await res.json();
      if (res.ok && (data.status === "ok" || data.status === "already")) {
        setPassUrl(data.passUrl ?? null);
        setResult(data.status === "already" ? "already" : "ok");
      } else {
        setResult("error");
      }
    } catch {
      setResult("error");
    } finally {
      setSubmitting(false);
    }
  }

  if (result === "ok") {
    return (
      <div className="text-center">
        <p className="font-[family-name:var(--font-brand)] text-2xl tracking-wider text-bs-cream mb-2">
          CI SEI
        </p>
        <p className="font-body text-sm text-bs-cream/60">
          Sei in lista. Ti mandiamo il pass anche via email.
        </p>
        {passUrl ? <PassDownload href={passUrl} /> : null}
      </div>
    );
  }

  if (result === "already") {
    return (
      <div className="text-center">
        <p className="font-[family-name:var(--font-brand)] text-2xl tracking-wider text-bs-cream mb-2">
          GIÀ DENTRO
        </p>
        <p className="font-body text-sm text-bs-cream/60">Eri già in lista per questa data.</p>
        {passUrl ? <PassDownload href={passUrl} /> : null}
      </div>
    );
  }

  if (result === "error") {
    return (
      <p className="font-body text-sm text-bs-burgundy">
        Errore durante la registrazione. Riprova dalla pagina evento.
      </p>
    );
  }

  const fieldClass =
    "w-full bg-transparent border-b border-bs-cream/20 px-0 py-2 font-body text-sm text-bs-cream text-center placeholder:text-bs-cream/25 focus:outline-none focus:border-bs-cream/50 transition-colors";
  const labelClass =
    "block font-[family-name:var(--font-brand)] text-[10px] uppercase tracking-[0.3em] text-bs-cream/50 mb-2 text-center";

  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-4">
      <div className="w-full">
        <label htmlFor={phoneFieldId} className={labelClass}>
          Telefono <span aria-hidden="true">*</span>
        </label>
        <input
          id={phoneFieldId}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="333 123 4567"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            setError(null);
          }}
          aria-invalid={!!error}
          className={fieldClass}
        />
      </div>

      <div className="w-full">
        <label htmlFor={instagramFieldId} className={labelClass}>
          Instagram <span className="text-bs-cream/30">(opzionale)</span>
        </label>
        <input
          id={instagramFieldId}
          type="text"
          autoComplete="off"
          placeholder="@iltuonome"
          value={instagram}
          onChange={(e) => {
            setInstagram(e.target.value);
            setError(null);
          }}
          className={fieldClass}
        />
      </div>

      {error && (
        <p role="alert" className="font-body text-xs text-bs-burgundy text-center">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleSubmit}
        disabled={submitting}
        className="min-h-[44px] px-8 py-3 bg-bs-cream text-[#0a0a0a] font-[family-name:var(--font-brand)] text-xs uppercase tracking-[0.15em] rounded-md hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
      >
        {submitting ? "..." : "ISCRIVIMI"}
      </button>
    </div>
  );
}
