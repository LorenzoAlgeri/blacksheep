import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { basePath } from "@/lib/base-path";
import { DoorScanner } from "@/components/admin/DoorScanner";

export const metadata: Metadata = {
  title: "Ingressi — BLACK SHEEP Admin",
  robots: { index: false, follow: false },
};

type PageProps = {
  params: Promise<{ id: string }>;
};

/**
 * The door screen. Open it on the phone that stays at the entrance: the guest
 * list downloads once and the scanning keeps working without network.
 */
export default async function EventScanPage({ params }: PageProps) {
  const session = await auth();
  if (!session) notFound();

  const { id } = await params;

  const supabase = getSupabase();
  const { data: event } = await supabase
    .from("list_events")
    .select("id, title, event_date")
    .eq("id", id)
    .maybeSingle();

  if (!event) notFound();

  return (
    <div className="mx-auto max-w-md py-6">
      <Link
        href={`${basePath}/admin/events/${id}/registrations`}
        className="mb-4 inline-block font-body text-xs text-bs-cream/40 underline hover:text-bs-cream/70"
      >
        ← Torna alle registrazioni
      </Link>

      <DoorScanner eventId={event.id} eventTitle={event.title} />

      <p className="mt-6 font-body text-[11px] leading-relaxed text-bs-cream/30">
        Prima di aprire le porte, tocca &quot;Aggiorna la lista&quot; con la rete attiva: da quel
        momento gli ingressi funzionano anche senza segnale e vengono inviati da soli appena il
        telefono torna online.
      </p>
    </div>
  );
}
