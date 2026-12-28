interface SuccessMessageProps {
  /** True when at least one event is open: joining its list is a separate step. */
  hasOpenEvents?: boolean;
}

export function SuccessMessage({ hasOpenEvents = false }: SuccessMessageProps) {
  return (
    <div className="flex flex-col items-center gap-4 animate-fade-in-up">
      <svg width="48" height="48" viewBox="0 0 48 48" fill="none" className="text-bs-green">
        <circle cx="24" cy="24" r="22" stroke="currentColor" strokeWidth="2" opacity="0.4" />
        <path
          d="M14 24l7 7 13-13"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-checkmark"
        />
      </svg>
      <p className="font-[family-name:var(--font-brand)] text-2xl tracking-wider text-bs-cream">
        CI SEI
      </p>
      <p className="font-body text-sm text-bs-cream/50 text-center max-w-[260px] [text-wrap:pretty]">
        Controlla la tua email e conferma l&apos;iscrizione. Se non la trovi, guarda in Spam o
        Promozioni.
      </p>
      {hasOpenEvents && (
        <div className="flex flex-col items-center gap-3 max-w-[280px] text-center">
          <p className="font-body text-sm text-bs-cream/70 [text-wrap:pretty]">
            Questa è la newsletter: per entrare a una serata devi iscriverti anche alla sua lista.
          </p>
          <a
            href="#bs-list-heading"
            className="inline-flex items-center min-h-[44px] px-4 font-[family-name:var(--font-brand)] text-xs uppercase tracking-[0.15em] text-bs-cream underline underline-offset-4 hover:opacity-80 transition-opacity motion-reduce:transition-none"
          >
            Vai alla lista
          </a>
        </div>
      )}
    </div>
  );
}
