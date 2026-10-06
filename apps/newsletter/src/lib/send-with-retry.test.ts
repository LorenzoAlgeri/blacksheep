import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendWithRetry } from "./send-with-retry";

type SendResult = { error: { statusCode?: number | null; name?: string; message?: string } | null };

const ok: SendResult = { error: null };
const failure = (statusCode: number | null, name = "application_error"): SendResult => ({
  error: { statusCode, name, message: "boom" },
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

/** Starts the retry loop and lets every pending back-off timer fire. */
async function run(send: () => Promise<SendResult>, opts?: Parameters<typeof sendWithRetry>[1]) {
  const pending = sendWithRetry(send, opts);
  await vi.runAllTimersAsync();
  return pending;
}

describe("sendWithRetry", () => {
  it("sends once and reports success when the first attempt goes through", async () => {
    const send = vi.fn().mockResolvedValue(ok);

    const result = await run(send);

    expect(send).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ error: null, attempts: 1 });
  });

  it("retries a 429 and succeeds on the second attempt", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(failure(429, "rate_limit_exceeded"))
      .mockResolvedValue(ok);

    const result = await run(send);

    expect(send).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ error: null, attempts: 2 });
  });

  it("waits 300 ms before the first retry and 900 ms before the second", async () => {
    const send = vi.fn().mockResolvedValue(failure(500));
    const pending = sendWithRetry(send);

    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(299);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(899);
    expect(send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(3);

    await pending;
  });

  it("does not retry a validation error (422): the same request would fail again", async () => {
    const send = vi.fn().mockResolvedValue(failure(422, "validation_error"));

    const result = await run(send);

    expect(send).toHaveBeenCalledTimes(1);
    expect(result.error).toMatchObject({ statusCode: 422, name: "validation_error" });
    expect(result.attempts).toBe(1);
  });

  it.each([400, 401, 403, 404, 409])("does not retry a %i", async (statusCode) => {
    const send = vi.fn().mockResolvedValue(failure(statusCode));

    await run(send);

    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each([500, 502, 503, 504])("retries a %i", async (statusCode) => {
    const send = vi.fn().mockResolvedValueOnce(failure(statusCode)).mockResolvedValue(ok);

    const result = await run(send);

    expect(send).toHaveBeenCalledTimes(2);
    expect(result.error).toBeNull();
  });

  it("gives up after two retries on a persistent 500 and returns that error", async () => {
    const send = vi.fn().mockResolvedValue(failure(500, "internal_server_error"));

    const result = await run(send);

    expect(send).toHaveBeenCalledTimes(3);
    expect(result.error).toMatchObject({ statusCode: 500, name: "internal_server_error" });
    expect(result.attempts).toBe(3);
  });

  it("retries when the SDK reports a network failure (null status code)", async () => {
    const send = vi.fn().mockResolvedValueOnce(failure(null)).mockResolvedValue(ok);

    const result = await run(send);

    expect(send).toHaveBeenCalledTimes(2);
    expect(result.error).toBeNull();
  });

  it("retries when send throws, then succeeds", async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error("socket hang up")).mockResolvedValue(ok);

    const result = await run(send);

    expect(send).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ error: null, attempts: 2 });
  });

  it("never rejects: a send that keeps throwing comes back as an error result", async () => {
    const send = vi.fn().mockRejectedValue(new Error("socket hang up"));

    const result = await run(send);

    expect(send).toHaveBeenCalledTimes(3);
    expect(result.attempts).toBe(3);
    expect(result.error).toMatchObject({ statusCode: null, message: "socket hang up" });
  });

  it.each(["daily_quota_exceeded", "monthly_quota_exceeded"])(
    "does not retry a 429 caused by %s: waiting a second does not refill a quota",
    async (name) => {
      const send = vi.fn().mockResolvedValue(failure(429, name));

      const result = await run(send);

      expect(send).toHaveBeenCalledTimes(1);
      expect(result.error).toMatchObject({ statusCode: 429, name });
    },
  );

  it("honours custom delays: one entry means one retry", async () => {
    const send = vi.fn().mockResolvedValue(failure(500));

    const result = await run(send, { delaysMs: [10] });

    expect(send).toHaveBeenCalledTimes(2);
    expect(result.attempts).toBe(2);
  });
});
