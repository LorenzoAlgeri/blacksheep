import { describe, it, expect, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), getSupabase: vi.fn() }));

vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/supabase", () => ({ getSupabase: mocks.getSupabase }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/components/admin/EventForm", () => ({ EventForm: () => null }));

import EditEventPage from "./page";

describe("EditEventPage access", () => {
  // The layout redirect is not enough: layout and page render in parallel, so
  // without its own check the page streams the event row to anyone.
  it("reads nothing from the database without a session", async () => {
    mocks.auth.mockResolvedValue(null);
    mocks.getSupabase.mockImplementation(() => {
      throw new Error("DATABASE_READ");
    });
    await expect(EditEventPage({ params: Promise.resolve({ id: "e1" }) })).rejects.toThrow(
      "NOT_FOUND",
    );
    expect(mocks.getSupabase).not.toHaveBeenCalled();
  });
});
