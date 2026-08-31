"use client";

import { useId, useState } from "react";
import { Dialog, DialogHeader, DialogContent, DialogFooter } from "@/components/dialog";
import { normalizePhone, normalizeInstagramHandle } from "@/lib/contact-fields";

interface PhoneRequiredDialogProps {
  open: boolean;
  /** Receives the phone in E.164 and the bare instagram handle when given. */
  onSubmit: (phone: string, instagram: string | undefined) => void;
  onCancel: () => void;
  isSubmitting?: boolean;
}

/**
 * Shown when a confirmed subscriber registers for an event but has no phone on
 * file (the API answers `phone_required`). Asked once: after this the number is
 * stored and the dialog never appears again for that person.
 *
 * Mirrors GenderRequiredDialog — same shape, same copy register.
 */
export function PhoneRequiredDialog({
  open,
  onSubmit,
  onCancel,
  isSubmitting = false,
}: PhoneRequiredDialogProps) {
  const titleId = useId();
  const descId = useId();
  const phoneFieldId = useId();
  const instagramFieldId = useId();
  const errorId = useId();

  const [phone, setPhone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit() {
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
    onSubmit(normalizedPhone, normalizedInstagram);
  }

  const fieldClass =
    "w-full bg-transparent border-b border-bs-cream/15 px-0 py-2 font-body text-sm text-bs-cream placeholder:text-bs-cream/25 focus:outline-none focus:border-bs-cream/40 transition-colors";
  const labelClass =
    "block font-[family-name:var(--font-brand)] text-[10px] uppercase tracking-[0.3em] text-bs-cream/50 mb-2";

  return (
    <Dialog open={open} onClose={onCancel} ariaLabelledBy={titleId} ariaDescribedBy={descId}>
      <DialogHeader id={titleId}>UN&apos;ULTIMA COSA</DialogHeader>
      <DialogContent id={descId}>
        <p className="mb-4 text-sm">
          Lasciaci un numero: la sera dell&apos;evento le comunicazioni last-minute passano da lì,
          non dalla mail.
        </p>

        <div className="flex flex-col gap-4">
          <div>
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
              aria-describedby={error ? errorId : undefined}
              className={fieldClass}
            />
          </div>

          <div>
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
            <p id={errorId} role="alert" className="font-body text-xs text-bs-burgundy">
              {error}
            </p>
          )}
        </div>
      </DialogContent>
      <DialogFooter>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] px-5 py-3 border border-bs-cream/20 text-bs-cream/60 font-[family-name:var(--font-brand)] text-xs uppercase tracking-[0.15em] rounded-md hover:border-bs-cream/40 hover:text-bs-cream/80 transition-all"
        >
          ANNULLA
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={isSubmitting}
          className="min-h-[44px] px-6 py-3 bg-bs-cream text-[#0a0a0a] font-[family-name:var(--font-brand)] text-xs uppercase tracking-[0.15em] rounded-md hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? "INVIO..." : "CONTINUA"}
        </button>
      </DialogFooter>
    </Dialog>
  );
}
