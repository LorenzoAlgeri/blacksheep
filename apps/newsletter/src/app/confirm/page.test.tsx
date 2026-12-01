import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, cleanup } from "@testing-library/react";
import ConfirmPage from "./page";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element -- test double for next/image
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));
// The GSAP entrance is not under test here (its timing is approved and untouched).
vi.mock("@/components/ConfirmMotion", () => ({
  ConfirmMotion: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const TOKEN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

async function renderConfirm(params: { already?: string; token?: string }) {
  const jsx = await ConfirmPage({ searchParams: Promise.resolve(params) });
  render(jsx);
}

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ConfirmPage — F8 sheep rain", () => {
  it("rains sheep after «SEI DEI NOSTRI», keyed to the confirmation but not to the raw token", async () => {
    vi.useFakeTimers();
    await renderConfirm({ token: TOKEN });
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByRole("heading", { name: "SEI DEI NOSTRI" })).toBeInTheDocument();
    expect(document.querySelector("[data-sheep-rain]")).not.toBeNull();
    const keys = Object.keys(localStorage);
    expect(keys.some((k) => k.includes("sheep-rain"))).toBe(true);
    expect(keys.some((k) => k.includes(TOKEN))).toBe(false);
  });

  it("never rains on «GIÀ CON NOI»", async () => {
    vi.useFakeTimers();
    await renderConfirm({ token: TOKEN, already: "1" });
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByRole("heading", { name: "GIÀ CON NOI" })).toBeInTheDocument();
    expect(document.querySelector("[data-sheep-rain]")).toBeNull();
  });
});
