import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { fetchAllRows } from "@/lib/fetch-all-rows";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface RegistrationRow {
  registered_at: string | null;
  source: string | null;
  subscriber: {
    email?: string | null;
    name?: string | null;
    status?: string | null;
    gender?: string | null;
    phone?: string | null;
    instagram_handle?: string | null;
  } | null;
}

/**
 * Escape a single CSV field per RFC 4180 plus formula-injection mitigation.
 *
 *  - [SEC-002] If the field starts with =, +, -, @, TAB or CR, prefix a
 *    single quote so Excel / Numbers / LibreOffice do not evaluate the
 *    cell as a formula. Without this, a malicious subscriber name like
 *    `=cmd|'/c calc'!A0` can execute arbitrary commands on the admin's
 *    machine when the CSV is opened.
 *  - Quote per RFC 4180 if the (post-prefix) value contains a comma,
 *    double-quote, CR or LF; double up any internal quotes.
 */
function csvField(value: string | null | undefined): string {
  if (value == null) return "";
  let str = String(value);
  // Some spreadsheet importers strip leading whitespace before formula
  // detection, so LF is included alongside TAB and CR.
  if (/^[=+\-@\t\r\n]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * GET /api/admin/events/[id]/registrations/export.csv — full CSV export.
 *
 * No pagination: streams the entire registration set for the event.
 * Headers: email, name, phone, instagram, status, gender, registered_at, source.
 */
export async function GET(_request: NextRequest, ctx: RouteContext) {
  const session = await auth();
  if (!session) {
    return Response.json({ error: "Non autorizzato" }, { status: 401 });
  }

  const { id } = await ctx.params;

  const supabase = getSupabase();

  // Fetch event slug for filename
  const { data: event } = await supabase
    .from("list_events")
    .select("slug")
    .eq("id", id)
    .maybeSingle();

  if (!event) {
    return Response.json({ error: "Evento non trovato" }, { status: 404 });
  }

  // Paged: an export that silently stops at 1000 rows is worse than no export.
  const { data: exportRows, error } = await fetchAllRows((from, to) =>
    supabase
      .from("list_event_registrations")
      .select(
        "registered_at, source, subscriber:subscribers(email, name, status, gender, phone, instagram_handle)",
      )
      .eq("event_id", id)
      .order("registered_at", { ascending: false })
      .range(from, to),
  );
  const data = exportRows as unknown as RegistrationRow[];

  if (error) {
    console.error("[ADMIN_EVENTS_REG] Export error:", error.message);
    return Response.json({ error: "Errore database" }, { status: 500 });
  }

  const rows = data;
  const header = "email,name,phone,instagram,status,gender,registered_at,source";
  const body = rows
    .map((r) => {
      const sub = r.subscriber ?? {};
      return [
        csvField(sub.email),
        csvField(sub.name),
        csvField(sub.phone),
        csvField(sub.instagram_handle),
        csvField(sub.status),
        csvField(sub.gender),
        csvField(r.registered_at),
        csvField(r.source),
      ].join(",");
    })
    .join("\n");

  const csv = body.length > 0 ? `${header}\n${body}\n` : `${header}\n`;
  const filename = `event-${event.slug}-registrations.csv`;

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
