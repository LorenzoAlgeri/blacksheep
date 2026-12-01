"use client";

import Link from "next/link";
import { Illustration } from "@/components/firma/Illustration";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center bg-black px-6 text-center">
      {/* G3: line illustration, cream on dark with the burgundy accent. */}
      <Illustration name="lost" size={140} className="mb-6" />
      <p className="mb-3 font-[family-name:var(--font-brand)] text-[10px] uppercase tracking-[0.45em] text-bs-cream/30">
        Every Monday
      </p>
      <h1 className="font-[family-name:var(--font-brand)] text-4xl tracking-wider text-bs-cream">
        ERRORE
      </h1>
      <p className="font-body text-sm text-bs-cream/50 mt-4 max-w-xs">
        Qualcosa non ha funzionato. Riprova tra qualche istante.
      </p>
      {error.digest && (
        <p className="font-body text-[10px] text-bs-cream/20 mt-2 font-mono">{error.digest}</p>
      )}
      <button
        type="button"
        onClick={reset}
        className="mt-8 font-[family-name:var(--font-brand)] text-sm tracking-[0.15em] text-black bg-bs-cream px-8 py-3 rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
      >
        RIPROVA
      </button>
      {/* B12: a clear way out, back to the landing. */}
      <Link
        href="/"
        className="mt-4 font-body text-[10px] uppercase tracking-[0.2em] text-bs-cream/40 underline-offset-4 transition-colors hover:text-bs-cream/70 hover:underline focus-visible:text-bs-cream/70"
      >
        Torna alla home
      </Link>
      <p className="mt-10 font-body text-[10px] uppercase tracking-[0.1em] text-bs-cream/20">
        BLACK SHEEP
      </p>
    </div>
  );
}
