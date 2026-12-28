import Image from "next/image";
import { ConfirmMotion } from "@/components/ConfirmMotion";
import { CompleteProfile } from "@/components/CompleteProfile";
import { basePath } from "@/lib/base-path";
import { formatEventDate } from "@/lib/dates";
import { fetchJoinableEvents } from "@/lib/events/fetchJoinableEvents";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ already?: string; event?: string; token?: string }>;
}) {
  const { already, event: hasEvent, token } = await searchParams;

  // Confirming the email puts nobody on a list, except for the events already
  // requested (`hasEvent`). Everyone else gets the open ones here, one click away.
  const joinableEvents =
    token && UUID_RE.test(token) && !hasEvent ? await fetchJoinableEvents() : [];

  const mainSiteUrl = process.env.NEXT_PUBLIC_MAIN_SITE_URL ?? "/";

  return (
    <ConfirmMotion>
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
            Sei in lista per l&apos;evento: il pass ti arriva via email.
          </p>
        )}

        {joinableEvents.length > 0 && (
          <div className="mt-8 flex w-full max-w-xs flex-col gap-3">
            <p className="font-body text-sm leading-relaxed text-bs-cream/70 [text-wrap:pretty]">
              {already
                ? "Vuoi entrare a una serata, o non trovi più il pass? Clicca qui sotto e te lo mandiamo via email."
                : "Non sei ancora in lista per una serata. Ti basta un click:"}
            </p>
            {joinableEvents.map((event) => (
              // A plain anchor: this GET registers the person, so it must never
              // be prefetched the way next/link does.
              <a
                key={event.slug}
                href={`${basePath}/api/events/register-from-email?token=${token}&event_slug=${encodeURIComponent(event.slug)}`}
                className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-md bg-bs-cream px-6 py-3 text-black hover:opacity-90 transition-opacity motion-reduce:transition-none"
              >
                <span className="font-[family-name:var(--font-brand)] text-sm uppercase tracking-[0.15em]">
                  Entra in lista
                </span>
                <span className="font-body text-xs">
                  {event.title} · {formatEventDate(event.event_date)}
                </span>
              </a>
            ))}
          </div>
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
