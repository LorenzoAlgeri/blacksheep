import { getSupabase } from "@/lib/supabase";

export interface JoinableEvent {
  slug: string;
  title: string;
  event_date: string;
}

const MAX_EVENTS = 3;

/**
 * Upcoming events a confirmed subscriber can still join with one click.
 *
 * Closed and full lists are left out here because the one-click route
 * (/api/events/register-from-email) checks neither. Never throws: the page that
 * shows these has a more important message to deliver.
 */
export async function fetchJoinableEvents(): Promise<JoinableEvent[]> {
  if (process.env.BLACKSHEEP_LIST_ENABLED !== "true") return [];

  try {
    const supabase = getSupabase();
    const now = new Date();
    const { data, error } = await supabase
      .from("list_events")
      .select("id, slug, title, event_date, registration_deadline, capacity")
      .eq("status", "published")
      .gte("event_date", now.toISOString())
      .order("event_date", { ascending: true })
      .limit(MAX_EVENTS);
    if (error) throw new Error(error.message);

    const checked = await Promise.all(
      (data ?? []).map(async (event) => {
        if (event.registration_deadline && new Date(event.registration_deadline) < now) return null;
        if (typeof event.capacity === "number") {
          const { count, error: countError } = await supabase
            .from("list_event_registrations")
            .select("id", { count: "exact", head: true })
            .eq("event_id", event.id);
          if (countError || (count ?? 0) >= event.capacity) return null;
        }
        return { slug: event.slug, title: event.title, event_date: event.event_date };
      }),
    );
    return checked.filter((event): event is JoinableEvent => event !== null);
  } catch (err) {
    console.error("[CONFIRM] Open events lookup failed:", err instanceof Error ? err.message : err);
    return [];
  }
}
