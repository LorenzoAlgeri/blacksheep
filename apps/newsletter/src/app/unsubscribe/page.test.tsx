import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import UnsubscribePage from "./page";

const TOKEN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element -- test double for next/image
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(`token=${TOKEN}`),
}));

beforeEach(() => {
  sessionStorage.clear();
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => cleanup());

describe("UnsubscribePage — F15 + G3", () => {
  it("states the outcome in real text while a decorative line dissolves", () => {
    const { container } = render(<UnsubscribePage />);
    expect(screen.getByRole("heading", { level: 1, name: "DISISCRITTO" })).toBeInTheDocument();
    expect(screen.getByText(/non riceverai pi/i)).toBeInTheDocument();
    const row = container.querySelector<HTMLElement>("[data-dissolve]")!;
    expect(row).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector('[data-illustration="envelope-gone"]')).not.toBeNull();
  });

  it("offers a clear way back to the landing", () => {
    render(<UnsubscribePage />);
    expect(screen.getByRole("link", { name: /torna alla newsletter/i })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("never stores the raw token as a key", () => {
    render(<UnsubscribePage />);
    expect(Object.keys(sessionStorage).some((k) => k.includes(TOKEN))).toBe(false);
    expect(Object.keys(sessionStorage).some((k) => k.includes("dissolve"))).toBe(true);
  });
});
