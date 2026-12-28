import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { sendConfirmationEmail } from "./confirmation-mailer";

const { state } = vi.hoisted(() => ({
  state: {
    intents: { data: [] as unknown[] | null, error: null as unknown },
    /** When set, the intents lookup throws instead of answering. */
    intentsThrow: false,
    sendCalls: [] as Array<{ subject: string; html: string }>,
  },
}));

vi.mock("@/lib/resend", () => ({
  getResend: () => ({
    emails: {
      send: vi.fn((payload: { subject: string; html: string }) => {
        state.sendCalls.push(payload);
        return Promise.resolve({ error: null });
      }),
    },
  }),
}));

const NOW = new Date("2026-12-28T20:00:00.000Z");
const event = {
  title: "Closing Party",
  event_date: "2026-12-28T22:00:00.000Z",
  status: "published",
  registration_deadline: null as string | null,
};

const supabase = {
  from: (table: string) => {
    if (table === "site_config") {
      const builder = {
        select: () => builder,
        eq: () => builder,
        single: () => Promise.resolve({ data: { tagline: "EVERY MONDAY", venue: "11 Clubroom" } }),
      };
      return builder;
    }
    if (table === "pending_event_intents") {
      if (state.intentsThrow) throw new Error("network");
      return { select: () => ({ eq: () => Promise.resolve(state.intents) }) };
    }
    throw new Error(`Unexpected table: ${table}`);
  },
} as unknown as Parameters<typeof sendConfirmationEmail>[0]["supabase"];

async function send() {
  const sent = await sendConfirmationEmail({
    supabase,
    subscriber: { id: "sub-1", email: "user@example.com", name: "Mario", token: "tok" },
    idempotencyKey: "confirm/sub-1/1",
    logTag: "TEST",
  });
  return { sent, email: state.sendCalls[0] };
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  state.intents = { data: [], error: null };
  state.intentsThrow = false;
  state.sendCalls = [];
});

afterEach(() => {
  vi.useRealTimers();
});

describe("sendConfirmationEmail", () => {
  it("talks about the newsletter when no list request is waiting", async () => {
    const { sent, email } = await send();
    expect(sent).toBe(true);
    expect(email.subject).toBe("Conferma la tua iscrizione — BLACK SHEEP");
    expect(email.html).toMatch(/serve anche la lista/i);
  });

  it("names the event when a list request is waiting for this confirmation", async () => {
    state.intents = { data: [{ event }], error: null };
    const { email } = await send();
    expect(email.subject).toBe("Conferma per entrare in lista — Closing Party");
    expect(email.html).toContain("Closing Party");
  });

  it("names the nearest event when more than one is waiting", async () => {
    const later = { ...event, title: "New Year", event_date: "2026-12-31T22:00:00.000Z" };
    state.intents = { data: [{ event: later }, { event }], error: null };
    const { email } = await send();
    expect(email.subject).toContain("Closing Party");
  });

  it.each([
    ["a past event", { event_date: "2026-12-25T22:00:00.000Z" }],
    ["an archived event", { status: "archived" }],
    ["an event whose list is closed", { registration_deadline: "2026-12-28T18:00:00.000Z" }],
  ])("does not promise the list for %s", async (_label, override) => {
    state.intents = { data: [{ event: { ...event, ...override } }], error: null };
    const { email } = await send();
    expect(email.subject).toBe("Conferma la tua iscrizione — BLACK SHEEP");
  });

  it("still names tonight's event once the doors are open", async () => {
    state.intents = {
      data: [{ event: { ...event, event_date: "2026-12-28T18:30:00.000Z" } }],
      error: null,
    };
    const { email } = await send();
    expect(email.subject).toContain("Closing Party");
  });

  it("still sends the email when the lookup fails", async () => {
    state.intentsThrow = true;
    const { sent, email } = await send();
    expect(sent).toBe(true);
    expect(email.subject).toBe("Conferma la tua iscrizione — BLACK SHEEP");
  });
});
