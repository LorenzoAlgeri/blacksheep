import { ScrambleText } from "@/components/firma/ScrambleText";

export function SuccessMessage() {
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
      {/* F7: «CI SEI» decodes once; screen readers get the final text. */}
      <ScrambleText
        as="p"
        text="CI SEI"
        className="font-[family-name:var(--font-brand)] text-2xl tracking-wider text-bs-cream"
      />
      <p className="font-body text-sm text-bs-cream/50 text-center max-w-[260px] [text-wrap:pretty]">
        Controlla la tua email e conferma l&apos;iscrizione.
      </p>
    </div>
  );
}
