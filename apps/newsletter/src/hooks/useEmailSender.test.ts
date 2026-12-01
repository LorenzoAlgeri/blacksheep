import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useEmailSender } from "./useEmailSender";
import { jobStore } from "@/components/firma/job-store";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

function json(body: unknown, ok = true) {
  return Promise.resolve({ ok, status: ok ? 200 : 500, json: async () => body } as Response);
}

beforeEach(() => {
  jobStore.reset();
  mockFetch.mockReset();
  mockFetch.mockImplementation((input: string) => {
    if (String(input).includes("/api/admin/subscribers")) {
      return json({ statusCounts: { confirmed: 2670 } });
    }
    if (String(input).includes("/api/admin/send")) {
      return json({ sent: 2670, total: 2670, status: "complete" });
    }
    throw new Error(`unexpected ${input}`);
  });
});
afterEach(() => vi.restoreAllMocks());

describe("useEmailSender — firma", () => {
  it("does not ask window.confirm when the hold gesture already confirmed (F2)", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { result } = renderHook(() => useEmailSender());
    await waitFor(() => expect(result.current.subscriberCount).toBe(2670));

    await act(async () => {
      await result.current.handleSend("Lunedì", "<p>x</p>", () => {}, { confirmed: true });
    });

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/admin/send"),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("still asks window.confirm without the gesture", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { result } = renderHook(() => useEmailSender());
    await act(async () => {
      await result.current.handleSend("Lunedì", "<p>x</p>", () => {});
    });
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(mockFetch).not.toHaveBeenCalledWith(
      expect.stringContaining("/api/admin/send"),
      expect.anything(),
    );
  });

  it("reports a successful send to everyone for the paper plane (F3) and the status island (F9)", async () => {
    const { result } = renderHook(() => useEmailSender());
    await waitFor(() => expect(result.current.subscriberCount).toBe(2670));
    await act(async () => {
      await result.current.handleSend("Lunedì", "<p>x</p>", () => {}, { confirmed: true });
    });
    expect(result.current.lastSend).toMatchObject({ sent: 2670, total: 2670 });
    expect(jobStore.getSnapshot()).toEqual([
      expect.objectContaining({ id: "newsletter-send", status: "done" }),
    ]);
  });

  it("marks the job as failed on an API error, with no plane", async () => {
    mockFetch.mockImplementation((input: string) =>
      String(input).includes("/send")
        ? json({ error: "boom" }, false)
        : json({ statusCounts: { confirmed: 1 } }),
    );
    const { result } = renderHook(() => useEmailSender());
    await act(async () => {
      await result.current.handleSend("Lunedì", "<p>x</p>", () => {}, { confirmed: true });
    });
    expect(result.current.lastSend).toBeNull();
    expect(result.current.result).toBe("Errore: boom");
    expect(jobStore.getSnapshot()[0]).toMatchObject({ id: "newsletter-send", status: "error" });
  });
});
