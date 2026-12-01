import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { buildPassUrl, verifyCheckinToken } from "@/lib/qr-token";
import { formatEventDate } from "@/lib/dates";
import { PassTicket } from "@/components/firma/public/PassTicket";
import { ticketDateParts } from "@/components/firma/public/pass-qr";

export const metadata: Metadata = {
  title: "Il tuo pass — BLACK SHEEP",
  // A pass link is personal: it must never end up in a search index.
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ token: string }>;
};

type PassState =
  | { kind: "valid"; eventTitle: string; eventDate: string; venue: string }
  | { kind: "used"; eventTitle: string; eventDate: string; venue: string; attendedAt: string }
  | { kind: "invalid" };

/**
 * Where the QR points.
 *
 * Guests scan their own pass out of curiosity, and a dead link would make them
 * think the pass is broken. This page reassures them and does nothing else: it
 * never records an entry — only the staff device can do that, behind a login.
 *
 * It deliberately shows no name: whoever holds the link holds the QR, and that
 * is not proof of who they are.
 */
async function loadPass(token: string): Promise<PassState> {
  const secret = process.env.QR_SIGNING_SECRET;
  if (!secret) return { kind: "invalid" };

  const verified = verifyCheckinToken(token, secret);
  if (!verified.valid) return { kind: "invalid" };

  const supabase = getSupabase();

  const { data: registration } = await supabase
    .from("list_event_registrations")
    .select("id, subscriber_id, event:list_events(id, title, event_date, venue)")
    .eq("id", verified.registrationId)
    .maybeSingle();

  const row = registration as unknown as {
    subscriber_id: string;
    event: { id: string; title: string; event_date: string; venue: string } | null;
  } | null;

  if (!row?.event) return { kind: "invalid" };

  // Scoped to this event on purpose: a guest who came last month must not see
  // tonight's pass reported as already used.
  const { data: attendance } = await supabase
    .from("event_attendance")
    .select("attended_at")
    .eq("event_id", row.event.id)
    .eq("subscriber_id", row.subscriber_id)
    .maybeSingle();

  const base = {
    eventTitle: row.event.title,
    eventDate: row.event.event_date,
    venue: row.event.venue,
  };

  return attendance?.attended_at
    ? { kind: "used", ...base, attendedAt: attendance.attended_at }
    : { kind: "valid", ...base };
}

export default async function PassPage({ params }: PageProps) {
  if (process.env.BLACKSHEEP_LIST_ENABLED !== "true") notFound();

  const { token } = await params;
  const pass = await loadPass(token);

  return (
    <main className="relative z-10 flex min-h-dvh flex-1 flex-col items-center justify-center px-6 text-center">
      <h1
        className="font-[family-name:var(--font-brand)] text-3xl tracking-wider text-bs-cream [text-wrap:balance]"
        translate="no"
      >
        {pass.kind === "invalid" ? "PASS NON VALIDO" : "IL TUO PASS"}
      </h1>

      <div className="my-6 h-px w-full max-w-[200px] bg-gradient-to-r from-transparent via-bs-cream/15 to-transparent" />

      {pass.kind === "invalid" ? (
        <p className="max-w-xs font-body text-sm leading-relaxed text-bs-cream/60 [text-wrap:pretty]">
          Questo codice non corrisponde a nessun ingresso. Se sei in lista, riapri il link
          &quot;Scarica il pass&quot; dall&apos;email di conferma.
        </p>
      ) : (
        <>
          <p className="font-[family-name:var(--font-brand)] text-lg uppercase tracking-[0.04em] text-bs-cream">
            {pass.eventTitle}
          </p>
          <p className="mt-2 font-body text-sm text-bs-cream/60">
            {formatEventDate(pass.eventDate)}
          </p>
          <p className="mt-1 font-body text-xs text-bs-cream/40">{pass.venue}</p>

          {pass.kind === "used" ? (
            <p className="mt-6 max-w-xs font-body text-sm leading-relaxed text-amber-300 [text-wrap:pretty]">
              Ingresso già registrato alle{" "}
              {new Date(pass.attendedAt).toLocaleTimeString("it-IT", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Europe/Rome",
              })}
              .
            </p>
          ) : (
            <>
              {/* F6 / F17: the same QR as the PDF (it points to this page). */}
              <PassTicket
                qrValue={buildPassUrl(
                  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
                  token,
                )}
                day={ticketDateParts(pass.eventDate)?.day}
                month={ticketDateParts(pass.eventDate)?.month}
                className="mt-8 w-full max-w-[260px]"
              />
              <p className="mt-6 max-w-xs font-body text-sm leading-relaxed text-bs-cream/60 [text-wrap:pretty]">
                Mostra questo QR, o quello del PDF, allo staff all&apos;ingresso. Non serve fare
                altro da qui.
              </p>
            </>
          )}
        </>
      )}
    </main>
  );
}
