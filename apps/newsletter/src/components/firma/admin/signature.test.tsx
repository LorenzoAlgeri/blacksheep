import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { LogoDraw } from "./LogoDraw";
import { TonightPill } from "./TonightPill";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function setReducedMotion(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
}

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

describe("LogoDraw (F1 / G5)", () => {
  beforeEach(() => setReducedMotion(false));

  it("draws the first time in the session", () => {
    render(<LogoDraw onceKey="admin-logo" />);
    const logo = screen.getByRole("img", { name: "BLACK SHEEP" });
    expect(logo).toHaveAttribute("data-drawing", "true");
    expect(logo.querySelectorAll("path")).toHaveLength(2);
  });

  it("stays still on the next arrival in the same session", () => {
    render(<LogoDraw onceKey="admin-logo" />);
    cleanup();
    render(<LogoDraw onceKey="admin-logo" />);
    expect(screen.getByRole("img", { name: "BLACK SHEEP" })).toHaveAttribute(
      "data-drawing",
      "false",
    );
  });

  it("never draws with reduced motion", () => {
    setReducedMotion(true);
    render(<LogoDraw onceKey="admin-logo" />);
    expect(screen.getByRole("img", { name: "BLACK SHEEP" })).toHaveAttribute(
      "data-drawing",
      "false",
    );
  });
});

describe("TonightPill (F11)", () => {
  const mockFetch = vi.fn();

  beforeEach(() => {
    mockFetch.mockReset();
    vi.stubGlobal("fetch", mockFetch);
  });

  function respond(eventsPayload: unknown, guestPayload: unknown, guestOk = true) {
    mockFetch.mockImplementation((input: string) => {
      if (String(input).includes("/guestlist")) {
        return Promise.resolve({ ok: guestOk, json: async () => guestPayload });
      }
      return Promise.resolve({ ok: true, json: async () => eventsPayload });
    });
  }

  const now = () => new Date("2026-11-30T21:00:00Z");

  it("shows how many are inside tonight and links to the registrations", async () => {
    respond(
      {
        events: [{ id: "e1", event_date: "2026-11-30T22:00:00Z", status: "published" }],
      },
      {
        guests: [{ attendedAt: "2026-11-30T22:05:00Z" }, { attendedAt: null }, { attendedAt: "x" }],
      },
    );
    render(<TonightPill basePath="/newsletter" now={now} />);
    const link = await screen.findByRole("link", { name: /STASERA.*2.*dentro/ });
    expect(link).toHaveAttribute("href", "/admin/events/e1/registrations");
    expect(String(mockFetch.mock.calls[0][0])).toContain("/newsletter/api/admin/events?");
  });

  it("renders nothing when no event is on tonight", async () => {
    respond(
      { events: [{ id: "e1", event_date: "2026-12-07T22:00:00Z", status: "published" }] },
      {},
    );
    const { container } = render(<TonightPill basePath="" now={now} />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing when the guest list cannot be read", async () => {
    respond(
      { events: [{ id: "e1", event_date: "2026-11-30T22:00:00Z", status: "published" }] },
      { error: "x" },
      false,
    );
    const { container } = render(<TonightPill basePath="" now={now} />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    expect(container).toBeEmptyDOMElement();
  });
});
