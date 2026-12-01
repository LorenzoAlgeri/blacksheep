import Image from "next/image";
import { ConfirmMotion } from "@/components/ConfirmMotion";
import { CompleteProfile } from "@/components/CompleteProfile";
import { SheepRain } from "@/components/firma/public/SheepRain";
import { shortHash } from "@/components/firma/public/hash";

export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ already?: string; event?: string; token?: string }>;
}) {
  const { already, event: hasEvent, token } = await searchParams;

  const mainSiteUrl = process.env.NEXT_PUBLIC_MAIN_SITE_URL ?? "/";

  return (
    <ConfirmMotion>
      {/* F8: the welcome party, once per confirmation, only for a fresh one.
          Keyed to a hash of the token (the token itself unsubscribes); a link
          without a token shares one key per browser. Starts once the title has
          landed in ConfirmMotion's timeline (~1 s). */}
      {!already && (
        <SheepRain onceKey={`confirm:${token ? shortHash(token) : "no-token"}`} delayMs={900} />
      )}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
        {/* Logo */}
        <div data-confirm="logo">
          <Image
            src="/bs-logo.svg"
            alt="BLACK SHEEP"
            width={100}
            height={65}
            className="opacity-60"
            style={{
              height: "auto",
              filter:
                "brightness(0) saturate(100%) invert(99%) sepia(3%) saturate(200%) hue-rotate(30deg)",
            }}
          />
        </div>

        {/* Title */}
        <h1
          data-confirm="title"
          className="font-[family-name:var(--font-brand)] text-4xl tracking-wider text-bs-cream mt-8 confirm-title-glow"
        >
          {already ? "GIÀ CON NOI" : "SEI DEI NOSTRI"}
        </h1>

        {/* Divider */}
        <div data-confirm="divider" className="w-full max-w-[200px] mt-6 mb-6">
          <div className="h-px bg-gradient-to-r from-transparent via-bs-cream/15 to-transparent" />
        </div>

        {/* Subtitle */}
        <p
          data-confirm="subtitle"
          className="font-body text-sm text-bs-cream/60 max-w-xs leading-relaxed"
        >
          {already
            ? "La tua email è già confermata. Ci vediamo presto."
            : "Iscrizione confermata. Riceverai tutti gli aggiornamenti per le prossime date in anteprima."}
        </p>

        {hasEvent && !already && (
          <p
            data-confirm="event-note"
            className="font-body text-sm text-bs-cream/50 max-w-xs leading-relaxed mt-3"
          >
            Sei anche in lista per l&apos;evento!
          </p>
        )}

        {/* Optional contact step — only for a fresh confirmation, and only when
            the token came through: nothing here is required. */}
        {token && !already && <CompleteProfile token={token} />}

        {/* Back link */}
        <a
          href={mainSiteUrl}
          data-confirm="back"
          className="font-body text-[10px] text-bs-cream/20 uppercase tracking-[0.2em] mt-10 hover:text-bs-cream/50 transition-colors duration-300"
        >
          Torna al sito
        </a>
      </main>
    </ConfirmMotion>
  );
}
