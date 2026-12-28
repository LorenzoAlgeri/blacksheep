import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useEventRegistration } from "./useEventRegistration";
import type { Gender } from "@/lib/validations";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const EVENT_ID = "00000000-0000-0000-0000-000000000001";

function makeResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body };
}

beforeEach(() => {
  mockFetch.mockReset();
});

describe("useEventRegistration", () => {
  it("starts in idle state", () => {
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    expect(result.current.state.kind).toBe("idle");
    expect(result.current.isSubmitting).toBe(false);
  });

  it("register() transitions to submitting then registered on success response", async () => {
    mockFetch.mockResolvedValueOnce(
      makeResponse({
        status: "registered",
        eventTitle: "Black Night",
        eventDate: "2026-05-09T22:00:00Z",
      }),
    );
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    expect(result.current.state.kind).toBe("registered");
    if (result.current.state.kind === "registered") {
      expect(result.current.state.eventTitle).toBe("Black Night");
      expect(result.current.state.eventDate).toBe("2026-05-09T22:00:00Z");
    }
  });

  it("register() transitions to pending_subscriber", async () => {
    mockFetch.mockResolvedValueOnce(
      makeResponse({ status: "pending_subscriber", message: "Conferma prima" }),
    );
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    expect(result.current.state.kind).toBe("pending_subscriber");
    if (result.current.state.kind === "pending_subscriber") {
      expect(result.current.state.email).toBe("user@example.com");
    }
  });

  it("register() transitions to already_registered", async () => {
    mockFetch.mockResolvedValueOnce(
      makeResponse({
        status: "already_registered",
        message: "Già iscritto",
        eventTitle: "Black Night",
        eventDate: "2026-05-09T22:00:00Z",
      }),
    );
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    expect(result.current.state.kind).toBe("already_registered");
    if (result.current.state.kind === "already_registered") {
      expect(result.current.state.eventTitle).toBe("Black Night");
    }
  });

  it("register() transitions to no_subscriber", async () => {
    mockFetch.mockResolvedValueOnce(
      makeResponse({ status: "no_subscriber", message: "Iscriviti prima" }),
    );
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    expect(result.current.state.kind).toBe("no_subscriber");
  });

  it("register() on HTTP 4xx → error state with server message", async () => {
    mockFetch.mockResolvedValueOnce(makeResponse({ error: "Errore interno." }, false, 500));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    expect(result.current.state.kind).toBe("error");
    if (result.current.state.kind === "error") {
      expect(result.current.state.message).toBe("Errore interno.");
    }
  });

  it("register() on HTTP 429 → error state with rate-limit message", async () => {
    mockFetch.mockResolvedValueOnce(
      makeResponse({ error: "Troppi tentativi. Riprova tra un minuto." }, false, 429),
    );
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    expect(result.current.state.kind).toBe("error");
    if (result.current.state.kind === "error") {
      expect(result.current.state.message).toContain("Troppi tentativi");
    }
  });

  it("register() on network error → error state", async () => {
    mockFetch.mockRejectedValueOnce(new Error("Network down"));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    expect(result.current.state.kind).toBe("error");
  });

  it("register() while submitting is idempotent (ignores double-click)", async () => {
    let resolveFirst!: (v: ReturnType<typeof makeResponse>) => void;
    mockFetch.mockReturnValueOnce(
      new Promise<ReturnType<typeof makeResponse>>((res) => {
        resolveFirst = res;
      }),
    );
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));

    act(() => {
      void result.current.register("user@example.com", "user@example.com");
    });

    // Second call while first is in-flight — should be ignored
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);

    resolveFirst(
      makeResponse({ status: "registered", eventTitle: "T", eventDate: "2026-05-09T22:00:00Z" }),
    );
  });

  it("dismiss() resets state to idle", async () => {
    mockFetch.mockResolvedValueOnce(makeResponse({ status: "no_subscriber", message: "" }));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    expect(result.current.state.kind).toBe("no_subscriber");
    act(() => {
      result.current.dismiss();
    });
    expect(result.current.state.kind).toBe("idle");
  });

  it("sends correct request body to API", async () => {
    mockFetch.mockResolvedValueOnce(
      makeResponse({ status: "registered", eventTitle: "T", eventDate: "2026-05-09T22:00:00Z" }),
    );
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("User@Example.COM", "User@Example.COM");
    });
    const [, init] = mockFetch.mock.calls[0];
    const body = JSON.parse(init.body as string);
    expect(body.eventId).toBe(EVENT_ID);
    expect(body.email).toBe("User@Example.COM");
    expect(body.emailConfirmation).toBe("User@Example.COM");
  });

  it("register() transitions to gender_required when server returns that status", async () => {
    mockFetch.mockResolvedValueOnce(makeResponse({ status: "gender_required" }));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    expect(result.current.state.kind).toBe("gender_required");
    if (result.current.state.kind === "gender_required") {
      expect(result.current.state.email).toBe("user@example.com");
      expect(result.current.state.emailConfirmation).toBe("user@example.com");
    }
  });

  it("submitGender() sends gender + stored email to API and transitions to registered", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "gender_required" }))
      .mockResolvedValueOnce(
        makeResponse({
          status: "registered",
          eventTitle: "Black Night",
          eventDate: "2026-05-09T22:00:00Z",
        }),
      );
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    expect(result.current.state.kind).toBe("gender_required");
    await act(async () => {
      await result.current.submitGender("female" as Gender);
    });
    expect(result.current.state.kind).toBe("registered");
    const [, init] = mockFetch.mock.calls[1];
    const body = JSON.parse(init.body as string);
    expect(body.gender).toBe("female");
    expect(body.email).toBe("user@example.com");
  });

  // ---- registerAndSubscribe() tests ----

  it("registerAndSubscribe() transitions to pending_confirmation on success", async () => {
    mockFetch.mockResolvedValueOnce(makeResponse({ status: "pending_confirmation" }));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.registerAndSubscribe(
        "user@example.com",
        "Mario",
        "female" as Gender,
        "+393331234567",
        undefined,
      );
    });
    expect(result.current.state.kind).toBe("pending_confirmation");
  });

  it("registerAndSubscribe() transitions to registered when subscriber already confirmed", async () => {
    mockFetch.mockResolvedValueOnce(
      makeResponse({
        status: "registered",
        eventTitle: "Black Night",
        eventDate: "2026-05-09T22:00:00Z",
      }),
    );
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.registerAndSubscribe(
        "user@example.com",
        undefined,
        "male" as Gender,
        "+393331234567",
        undefined,
      );
    });
    expect(result.current.state.kind).toBe("registered");
    if (result.current.state.kind === "registered") {
      expect(result.current.state.eventTitle).toBe("Black Night");
    }
  });

  it("registerAndSubscribe() prevents double submission", async () => {
    let resolveFirst!: (v: ReturnType<typeof makeResponse>) => void;
    mockFetch.mockReturnValueOnce(
      new Promise<ReturnType<typeof makeResponse>>((res) => {
        resolveFirst = res;
      }),
    );
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));

    act(() => {
      void result.current.registerAndSubscribe(
        "user@example.com",
        "Mario",
        "female" as Gender,
        "+393331234567",
        undefined,
      );
    });

    // Second call while first is in-flight — should be ignored
    await act(async () => {
      await result.current.registerAndSubscribe(
        "user@example.com",
        "Mario",
        "female" as Gender,
        "+393331234567",
        undefined,
      );
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);

    resolveFirst(makeResponse({ status: "pending_confirmation" }));
  });

  it("registerAndSubscribe() sends correct request body", async () => {
    mockFetch.mockResolvedValueOnce(makeResponse({ status: "pending_confirmation" }));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.registerAndSubscribe(
        "user@example.com",
        "Mario",
        "female" as Gender,
        "+393331234567",
        undefined,
      );
    });
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toContain("/api/events/register-and-subscribe");
    const body = JSON.parse(init.body as string);
    expect(body.eventId).toBe(EVENT_ID);
    expect(body.email).toBe("user@example.com");
    expect(body.name).toBe("Mario");
    expect(body.gender).toBe("female");
    expect(body.consentVersion).toBe("v1.0");
  });

  it("registerAndSubscribe() on network error → error state", async () => {
    mockFetch.mockRejectedValueOnce(new Error("Network down"));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.registerAndSubscribe(
        "user@example.com",
        undefined,
        "male" as Gender,
        "+393331234567",
        undefined,
      );
    });
    expect(result.current.state.kind).toBe("error");
  });

  it("submitGender() on error transitions to error state", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "gender_required" }))
      .mockResolvedValueOnce(makeResponse({ error: "Errore interno." }, false, 500));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    await act(async () => {
      await result.current.submitGender("female" as Gender);
    });
    expect(result.current.state.kind).toBe("error");
  });

  // A confirmed subscriber with neither gender nor phone on file: the server saves the
  // gender and only then asks for the number, so the gender answer can come back as
  // `phone_required`.
  it("submitGender() moves to phone_required when the server then asks for a number", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "gender_required" }))
      .mockResolvedValueOnce(makeResponse({ status: "phone_required" }));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    await act(async () => {
      await result.current.submitGender("female" as Gender);
    });

    expect(result.current.state).toEqual({
      kind: "phone_required",
      email: "user@example.com",
      emailConfirmation: "user@example.com",
    });
  });

  it("submitPhone() completes the registration after gender_required then phone_required", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "gender_required" }))
      .mockResolvedValueOnce(makeResponse({ status: "phone_required" }))
      .mockResolvedValueOnce(
        makeResponse({
          status: "registered",
          eventTitle: "Black Night",
          eventDate: "2026-05-09T22:00:00Z",
        }),
      );
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    await act(async () => {
      await result.current.submitGender("female" as Gender);
    });
    await act(async () => {
      await result.current.submitPhone("+393331234567", undefined);
    });

    expect(mockFetch).toHaveBeenCalledTimes(3);
    const phoneCallBody = JSON.parse(mockFetch.mock.calls[2][1].body as string);
    expect(phoneCallBody).toMatchObject({
      email: "user@example.com",
      emailConfirmation: "user@example.com",
      phone: "+393331234567",
    });
    expect(result.current.state.kind).toBe("registered");
  });

  it("submitGender() on network error transitions to error state", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "gender_required" }))
      .mockRejectedValueOnce(new Error("Network down"));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    await act(async () => {
      await result.current.submitGender("female" as Gender);
    });
    expect(result.current.state.kind).toBe("error");
  });
});

// ---------------------------------------------------------------------------
// Fase 0 — phone gate
// ---------------------------------------------------------------------------
describe("useEventRegistration — phone gate", () => {
  it("register() transitions to phone_required when the server asks for a number", async () => {
    mockFetch.mockResolvedValueOnce(makeResponse({ status: "phone_required" }));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));

    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });

    expect(result.current.state.kind).toBe("phone_required");
  });

  it("submitPhone() resends the registration with the phone and lands on registered", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "phone_required" }))
      .mockResolvedValueOnce(
        makeResponse({
          status: "registered",
          eventTitle: "Black Night",
          eventDate: "2026-05-09T22:00:00Z",
        }),
      );
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));

    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    await act(async () => {
      await result.current.submitPhone("+393331234567", "mario.rossi");
    });

    const secondCallBody = JSON.parse(mockFetch.mock.calls[1][1].body as string);
    expect(secondCallBody).toMatchObject({
      email: "user@example.com",
      phone: "+393331234567",
      instagram: "mario.rossi",
    });
    expect(result.current.state.kind).toBe("registered");
  });

  it("submitPhone() lands on pending_subscriber when the email is still to be confirmed", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "phone_required" }))
      .mockResolvedValueOnce(makeResponse({ status: "pending_subscriber" }));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    await act(async () => {
      await result.current.submitPhone("+393331234567", undefined);
    });
    expect(result.current.state).toEqual({ kind: "pending_subscriber", email: "user@example.com" });
  });

  it("submitGender() lands on pending_subscriber when the email is still to be confirmed", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "gender_required" }))
      .mockResolvedValueOnce(makeResponse({ status: "pending_subscriber" }));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));
    await act(async () => {
      await result.current.register("user@example.com", "user@example.com");
    });
    await act(async () => {
      await result.current.submitGender("female" as Gender);
    });
    expect(result.current.state).toEqual({ kind: "pending_subscriber", email: "user@example.com" });
  });

  it("submitPhone() does nothing when the flow is not waiting for a phone", async () => {
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));

    await act(async () => {
      await result.current.submitPhone("+393331234567", undefined);
    });

    expect(mockFetch).not.toHaveBeenCalled();
    expect(result.current.state.kind).toBe("idle");
  });

  it("registerAndSubscribe() sends the phone and instagram to the API", async () => {
    mockFetch.mockResolvedValueOnce(makeResponse({ status: "pending_confirmation" }));
    const { result } = renderHook(() => useEventRegistration(EVENT_ID));

    await act(async () => {
      await result.current.registerAndSubscribe(
        "user@example.com",
        "Mario",
        "male" as Gender,
        "+393331234567",
        "mario.rossi",
      );
    });

    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body).toMatchObject({ phone: "+393331234567", instagram: "mario.rossi" });
  });
});
