import { describe, it, expect } from "vitest";
import { renderEventRegistrationEmail } from "./event-registration";

const baseArgs = {
  eventTitle: "BLACK SHEEP — Monday Club Night",
  eventDate: new Date("2026-05-15T21:00:00+02:00"),
  eventVenue: "11 Clubroom — Corso Como, Milano",
  unsubscribeUrl: "https://blacksheep.community/api/unsubscribe?token=abc",
  siteUrl: "https://blacksheep.community",
};

describe("renderEventRegistrationEmail", () => {
  it("returns a non-empty HTML string", () => {
    const html = renderEventRegistrationEmail(baseArgs);
    expect(html).toBeTruthy();
    expect(html.length).toBeGreaterThan(500);
    expect(html).toMatch(/<!DOCTYPE html>/i);
  });

  it("includes the eventTitle (escaped)", () => {
    const html = renderEventRegistrationEmail(baseArgs);
    expect(html).toContain(baseArgs.eventTitle);
  });

  it("includes the eventVenue", () => {
    const html = renderEventRegistrationEmail(baseArgs);
    expect(html).toContain("Corso Como");
  });

  it("includes the unsubscribeUrl", () => {
    const html = renderEventRegistrationEmail(baseArgs);
    expect(html).toContain(baseArgs.unsubscribeUrl);
  });

  it("includes eventDescription when provided", () => {
    const html = renderEventRegistrationEmail({
      ...baseArgs,
      eventDescription: "Lista ingresso fino a mezzanotte. Dress: dark/streetwear.",
    });
    expect(html).toContain("Dress: dark");
  });

  it("omits description block when eventDescription is undefined", () => {
    const html = renderEventRegistrationEmail(baseArgs);
    expect(html).not.toContain("data-event-description");
  });

  it("omits description block when eventDescription is null", () => {
    const html = renderEventRegistrationEmail({ ...baseArgs, eventDescription: null });
    expect(html).not.toContain("data-event-description");
  });

  it("formats eventDate from Date object in it-IT locale", () => {
    const html = renderEventRegistrationEmail(baseArgs);
    // 15 May 2026 in Italian: "15 mag" or "15 maggio" depending on style.
    // Implementation choice: short form (e.g. "15 mag 2026"). Either way,
    // year and day must be present.
    expect(html).toMatch(/15.*mag/i);
    expect(html).toContain("2026");
  });

  it("formats eventDate from ISO string equivalently", () => {
    const fromIso = renderEventRegistrationEmail({
      ...baseArgs,
      eventDate: "2026-05-15T21:00:00+02:00",
    });
    const fromDate = renderEventRegistrationEmail({
      ...baseArgs,
      eventDate: new Date("2026-05-15T21:00:00+02:00"),
    });
    // Both must produce the same date snippet
    const dateMatchIso = fromIso.match(/\d{1,2}.*?2026/);
    const dateMatchDate = fromDate.match(/\d{1,2}.*?2026/);
    expect(dateMatchIso?.[0]).toBe(dateMatchDate?.[0]);
  });

  it("renders personalized heading when name is provided", () => {
    const html = renderEventRegistrationEmail({ ...baseArgs, name: "Mario" });
    expect(html).toContain("MARIO, SEI IN LISTA");
  });

  it("renders default heading when name is omitted", () => {
    const html = renderEventRegistrationEmail(baseArgs);
    expect(html).toContain("SEI IN LISTA");
    expect(html).not.toContain(", SEI IN LISTA");
  });

  it("escapes name to prevent XSS", () => {
    const html = renderEventRegistrationEmail({
      ...baseArgs,
      name: `<script>alert('x')</script>`,
    });
    expect(html).not.toContain("<script>alert('x')</script>");
    expect(html).toContain("&lt;SCRIPT&gt;");
  });

  it("escapes eventTitle to prevent XSS", () => {
    const html = renderEventRegistrationEmail({
      ...baseArgs,
      eventTitle: `<img onerror=alert(1)>`,
    });
    expect(html).not.toContain("<img onerror=");
    expect(html).toContain("&lt;img");
  });

  it("escapes eventVenue to prevent XSS", () => {
    const html = renderEventRegistrationEmail({
      ...baseArgs,
      eventVenue: `</td><script>foo</script>`,
    });
    expect(html).not.toContain("</td><script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("escapes eventDescription to prevent XSS", () => {
    const html = renderEventRegistrationEmail({
      ...baseArgs,
      eventDescription: `<a href="javascript:alert(1)">click</a>`,
    });
    expect(html).not.toContain(`href="javascript:`);
    expect(html).toContain("&lt;a");
  });

  it("includes privacy link via siteUrl", () => {
    const html = renderEventRegistrationEmail(baseArgs);
    expect(html).toContain(`${baseArgs.siteUrl}/privacy`);
  });
});

describe("renderEventRegistrationEmail — door pass", () => {
  const base = {
    name: "Mario",
    eventTitle: "Monday Night",
    eventDate: "2026-09-14T21:00:00.000Z",
    eventVenue: "11 Clubroom",
    eventDescription: null,
    unsubscribeUrl: "https://example.com/unsub",
    siteUrl: "https://example.com/newsletter",
  };

  it("links the pass when a pass URL is provided", () => {
    const html = renderEventRegistrationEmail({
      ...base,
      passUrl: "https://example.com/newsletter/api/events/pass?token=abc&event_slug=monday",
    });
    expect(html).toContain(
      "https://example.com/newsletter/api/events/pass?token=abc&amp;event_slug=monday",
    );
    expect(html).toMatch(/pass|ingresso/i);
  });

  it("omits the pass block entirely when no pass URL is given", () => {
    const html = renderEventRegistrationEmail(base);
    expect(html).not.toContain("SCARICA IL PASS");
  });

  // Gmail's app on iOS does not honour `color-scheme`: in its dark theme it
  // runs its own colour inversion over the message, and a background of pure
  // #000000 is exactly what it flips — which is how a black BLACK SHEEP email
  // arrived on Lorenzo's phone as a white one on 2026-09-20. An off-black sits
  // outside the range Gmail treats as invertible, so the email stays dark.
  // Same reason the text is #FFFFF3 and not #FFFFFF.
  it("uses no pure black, which Gmail's dark mode inverts into a white email", () => {
    const html = renderEventRegistrationEmail(baseArgs);
    expect(html).not.toMatch(/#000000/i);
    expect(html).not.toMatch(/#000/i);
  });

  it("uses no pure white either", () => {
    const html = renderEventRegistrationEmail(baseArgs);
    expect(html).not.toMatch(/#ffffff/i);
    expect(html).not.toMatch(/#fff/i);
  });

  // Both schemes, not just "dark": declaring one is how an email gets treated
  // as dark-mode-unaware, and an unaware email is one the client feels free to
  // invert. The colours stay dark inline regardless of what the client picks.
  it("declares that it handles both colour schemes itself", () => {
    const html = renderEventRegistrationEmail(baseArgs);
    expect(html).toMatch(/name="color-scheme"[^>]*content="light dark"/i);
    expect(html).toMatch(/name="supported-color-schemes"[^>]*content="light dark"/i);
  });
});
