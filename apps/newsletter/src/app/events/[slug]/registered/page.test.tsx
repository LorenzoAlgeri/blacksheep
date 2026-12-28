import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import EventRegisteredPage from "./page";

// vi.mock is hoisted by Vitest before imports, so next/image is mocked
// when EventRegisteredPage (which uses it) is first loaded.
vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));

/**
 * Async RSC test pattern: await the component function to get resolved JSX,
 * then render synchronously with @testing-library/react.
 */
async function renderPage(status: string | undefined) {
  const jsx = await EventRegisteredPage({
    searchParams: Promise.resolve(status !== undefined ? { status } : {}),
  });
  render(jsx);
}

describe("EventRegisteredPage", () => {
  it('renders "CI SEI" heading and confirmation subtitle for status=ok', async () => {
    await renderPage("ok");
    expect(screen.getByRole("heading", { name: /CI SEI/i })).toBeDefined();
    expect(screen.getByText(/Sei in lista/i)).toBeDefined();
    expect(screen.getByRole("link", { name: /Torna al sito/i })).toBeDefined();
  });

  it('renders "GIÀ DENTRO" heading and already-registered subtitle for status=already', async () => {
    await renderPage("already");
    // Use partial regex to avoid RTL accessor issues with accented capital À
    expect(screen.getByRole("heading", { name: /GIÀ DENTRO/ })).toBeDefined();
    expect(screen.getByText(/Eri già in lista/i)).toBeDefined();
  });

  it('renders "LINK NON VALIDO" heading and invalid-link subtitle for status=invalid', async () => {
    await renderPage("invalid");
    expect(screen.getByText(/LINK NON VALIDO/)).toBeDefined();
    expect(screen.getByText(/non è più attivo/i)).toBeDefined();
  });

  it('renders "EVENTO NON DISPONIBILE" heading and unavailable subtitle for status=event_unavailable', async () => {
    await renderPage("event_unavailable");
    expect(screen.getByText(/EVENTO NON DISPONIBILE/)).toBeDefined();
    expect(screen.getByText(/spostato/i)).toBeDefined();
  });
});

describe("EventRegisteredPage — phone gate", () => {
  async function renderWithParams(params: Record<string, string>) {
    const jsx = await EventRegisteredPage({ searchParams: Promise.resolve(params) });
    render(jsx);
  }

  it("shows the phone field for status=phone_required with token and slug", async () => {
    await renderWithParams({
      status: "phone_required",
      token: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      event_slug: "monday-club-night",
    });
    expect(screen.getByLabelText(/telefono/i)).toBeDefined();
  });

  it("falls back to the error copy when token or slug are missing", async () => {
    await renderWithParams({ status: "phone_required" });
    expect(screen.getByRole("heading", { name: /QUALCOSA È ANDATO STORTO/i })).toBeDefined();
  });
});

describe("EventRegisteredPage — pass", () => {
  async function renderWithParams(params: Record<string, string>) {
    const jsx = await EventRegisteredPage({ searchParams: Promise.resolve(params) });
    render(jsx);
  }

  it.each(["ok", "already"])("offers the pass right away for status=%s", async (status) => {
    await renderWithParams({ status, pass: "signed.pass/token" });
    expect(screen.getByRole("link", { name: /Scarica il pass/i })).toHaveAttribute(
      "href",
      expect.stringContaining("/api/events/pass?pass=signed.pass%2Ftoken"),
    );
  });

  it("shows no pass button without a pass, or on an error page", async () => {
    await renderWithParams({ status: "ok" });
    await renderWithParams({ status: "invalid", pass: "x" });
    expect(screen.queryByRole("link", { name: /Scarica il pass/i })).toBeNull();
  });

  it("does not promise a reminder that no code sends", async () => {
    await renderWithParams({ status: "ok" });
    expect(screen.queryByText(/promemoria/i)).toBeNull();
  });
});
