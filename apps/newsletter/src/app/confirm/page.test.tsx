import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import ConfirmPage from "./page";

const { state } = vi.hoisted(() => ({
  state: { events: [] as Array<{ slug: string; title: string; event_date: string }> },
}));

vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));
vi.mock("@/components/ConfirmMotion", () => ({
  ConfirmMotion: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/CompleteProfile", () => ({ CompleteProfile: () => <div>profile step</div> }));
vi.mock("@/lib/events/fetchJoinableEvents", () => ({
  fetchJoinableEvents: vi.fn(() => Promise.resolve(state.events)),
}));

const TOKEN = "11111111-2222-4333-8444-555555555555";

async function renderPage(params: Record<string, string>) {
  render(await ConfirmPage({ searchParams: Promise.resolve(params) }));
}

beforeEach(() => {
  state.events = [
    { slug: "closing-party", title: "Closing Party", event_date: "2026-12-28T22:00:00.000Z" },
  ];
});

describe("ConfirmPage", () => {
  it("tells who confirmed only the newsletter that they are not on the list, with one click to join", async () => {
    await renderPage({ token: TOKEN });
    expect(screen.getByText(/non sei ancora in lista/i)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /entra in lista.*closing party/i });
    expect(link.getAttribute("href")).toContain(
      `/api/events/register-from-email?token=${TOKEN}&event_slug=closing-party`,
    );
  });

  it("does not send people to the list they are already on", async () => {
    await renderPage({ token: TOKEN, event: "true" });
    expect(screen.getByText(/sei in lista/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /entra in lista/i })).not.toBeInTheDocument();
  });

  it("offers the list on a second click too, without claiming they are off it", async () => {
    await renderPage({ already: "true", token: TOKEN });
    expect(screen.queryByText(/non sei ancora in lista/i)).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /entra in lista.*closing party/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("profile step")).not.toBeInTheDocument();
  });

  it("shows no list block when no event is open", async () => {
    state.events = [];
    await renderPage({ token: TOKEN });
    expect(screen.queryByText(/non sei ancora in lista/i)).not.toBeInTheDocument();
    expect(screen.getByText("profile step")).toBeInTheDocument();
  });

  it("shows no list block without a valid token", async () => {
    await renderPage({ token: "nope" });
    expect(screen.queryByRole("link", { name: /entra in lista/i })).not.toBeInTheDocument();
  });
});
