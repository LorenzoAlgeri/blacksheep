import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, act, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DoorScanner } from "./DoorScanner";
import { signCheckinToken } from "@/lib/qr-token";

// The real reader needs a camera or a canvas; the loop is tested with a fake
// that returns whatever the test says is "in front of the lens" at each frame.
const { detectMock } = vi.hoisted(() => ({
  detectMock: vi.fn<(video: HTMLVideoElement) => Promise<string | null>>(),
}));
vi.mock("@/lib/qr-reader", () => ({
  createQrDetector: async () => ({ detect: (video: HTMLVideoElement) => detectMock(video) }),
}));

const SECRET = "test-signing-secret-at-least-32-chars-long";
const EVENT_ID = "55555555-5555-4555-8555-555555555555";
const REG_1 = "11111111-1111-4111-8111-111111111111";
const REG_2 = "22222222-2222-4222-8222-222222222222";
const TOKEN_1 = signCheckinToken(REG_1, SECRET);
const TOKEN_2 = signCheckinToken(REG_2, SECRET);
const UNKNOWN_TOKEN = signCheckinToken("99999999-9999-4999-8999-999999999999", SECRET);

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const guestlistResponse = {
  event: {
    id: EVENT_ID,
    slug: "monday-night",
    title: "Monday Night",
    eventDate: "2026-09-14T21:00:00.000Z",
  },
  guests: [
    {
      registrationId: REG_1,
      token: TOKEN_1,
      name: "Mario Rossi",
      gender: "male",
      email: "mario.rossi@test.com",
      registrationsCount: 7,
      attendanceCount: 5,
      attendedAt: null,
    },
    {
      registrationId: REG_2,
      token: TOKEN_2,
      name: "Giulia",
      gender: "female",
      email: "giulia@test.com",
      registrationsCount: 1,
      attendanceCount: 0,
      attendedAt: "2026-09-15T00:02:00.000Z",
    },
  ],
};

function respondJson(body: unknown, ok = true) {
  return Promise.resolve({ ok, status: ok ? 200 : 500, json: async () => body } as Response);
}

beforeEach(() => {
  localStorage.clear();
  mockFetch.mockReset();
  mockFetch.mockImplementation((input: string | URL) => {
    const url = String(input);
    if (url.includes("/guestlist")) return respondJson(guestlistResponse);
    if (url.includes("/checkin")) return respondJson({ results: [], saved: 0 });
    throw new Error(`Unexpected fetch: ${url}`);
  });
});

afterEach(() => cleanup());

async function typeCode(user: ReturnType<typeof userEvent.setup>, code: string) {
  await user.clear(screen.getByLabelText(/codice/i));
  // Pasted rather than typed key by key: a 42-character token made these the
  // slowest tests in the suite, and past the timeout under load. If one timed
  // out, its leftover keystrokes also landed in the next test's field.
  await user.paste(code);
  await user.click(screen.getByRole("button", { name: /controlla/i }));
}

describe("DoorScanner — the card the door reads", () => {
  it("shows the guest's email after a scan, to tell two people apart", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());
    await typeCode(user, TOKEN_1);
    expect(await screen.findByText("mario.rossi@test.com")).toBeInTheDocument();
  });

  it("shows how many nights the guest has actually walked in", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());
    await typeCode(user, TOKEN_1);
    expect(await screen.findByText(/5/)).toBeInTheDocument();
    expect(screen.getByText(/ingressi/i)).toBeInTheDocument();
  });

  it("shows how many nights the guest signed up for", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());
    await typeCode(user, TOKEN_1);
    expect(await screen.findByText(/in lista 7 volte/i)).toBeInTheDocument();
  });

  it("closes the card with the X, so the camera view is clear again", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());
    await typeCode(user, TOKEN_1);
    expect(await screen.findByText("mario.rossi@test.com")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /chiudi la scheda/i }));
    expect(screen.queryByText("mario.rossi@test.com")).toBeNull();
  });

  it("shows the card for someone already inside too — that is when you check hardest", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());
    await typeCode(user, TOKEN_2);
    expect(await screen.findByText("giulia@test.com")).toBeInTheDocument();
  });

  it("shows no card for a code that is not on the list", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());
    await typeCode(user, UNKNOWN_TOKEN);
    expect(await screen.findByText(/NON È IN LISTA/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /chiudi la scheda/i })).toBeNull();
  });

  it("says nothing rather than zero when the history could not be counted", async () => {
    mockFetch.mockImplementation((input: string | URL) => {
      const url = String(input);
      if (url.includes("/guestlist")) {
        return respondJson({
          ...guestlistResponse,
          guests: [
            {
              ...guestlistResponse.guests[0],
              registrationsCount: null,
              attendanceCount: null,
            },
          ],
        });
      }
      if (url.includes("/checkin")) return respondJson({ results: [], saved: 0 });
      throw new Error(`Unexpected fetch: ${url}`);
    });
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/1 in lista/i)).toBeInTheDocument());
    await typeCode(user, TOKEN_1);
    expect(await screen.findByText("mario.rossi@test.com")).toBeInTheDocument();
    expect(screen.queryByText(/in lista .* volte/i)).toBeNull();
    expect(screen.queryByText(/ingressi/i)).toBeNull();
  });
});

describe("DoorScanner", () => {
  it("downloads the guest list and shows how many people are expected", async () => {
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => {
      expect(screen.getByText(/2 in lista/i)).toBeInTheDocument();
    });
  });

  it("lets in a guest on the list and greets them by name", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByLabelText(/codice/i)).toBeInTheDocument());

    await typeCode(user, TOKEN_1);

    expect(await screen.findByText(/Mario Rossi/)).toBeInTheDocument();
    // Exact label: /entra/i would also match "GIÀ ENTRATO".
    expect(within(screen.getByRole("status")).getByText("ENTRA")).toBeInTheDocument();
  });

  it("blocks the second scan of the same pass", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByLabelText(/codice/i)).toBeInTheDocument());

    await typeCode(user, TOKEN_1);
    await typeCode(user, TOKEN_1);

    expect(screen.getByRole("status")).toHaveTextContent(/gi[àa] entrat/i);
  });

  it("remembers who is already inside after the phone reloads mid-shift", async () => {
    localStorage.setItem(`bs.door.${EVENT_ID}.in`, JSON.stringify([REG_1]));
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());

    await typeCode(user, TOKEN_1);

    expect(within(screen.getByRole("status")).getByText(/gi[àa] entrato/i)).toBeInTheDocument();
    expect(screen.getByText(/1 entrat/i)).toBeInTheDocument();
  });

  it("writes everyone let in to the device, so a reload does not forget them", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());

    await typeCode(user, TOKEN_1);

    expect(JSON.parse(localStorage.getItem(`bs.door.${EVENT_ID}.in`) ?? "null")).toEqual([REG_1]);
  });

  it("flags someone already marked present before the list was downloaded", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByLabelText(/codice/i)).toBeInTheDocument());

    await typeCode(user, TOKEN_2);

    expect(screen.getByRole("status")).toHaveTextContent(/gi[àa] entrat/i);
  });

  it("says clearly when the pass is not on tonight's list", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByLabelText(/codice/i)).toBeInTheDocument());

    await typeCode(user, UNKNOWN_TOKEN);

    expect(screen.getByRole("status")).toHaveTextContent(/non .* lista/i);
  });

  it("rejects something that is not one of our codes", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByLabelText(/codice/i)).toBeInTheDocument());

    await typeCode(user, "https://example.com/altro");

    expect(screen.getByRole("status")).toHaveTextContent(/non valido/i);
  });

  it("counts the people let in during the shift", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByLabelText(/codice/i)).toBeInTheDocument());

    await typeCode(user, TOKEN_1);

    expect(screen.getByText(/1 entrat/i)).toBeInTheDocument();
  });

  it("keeps working when the network drops and shows what is still to send", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByLabelText(/codice/i)).toBeInTheDocument());

    mockFetch.mockImplementation(() => Promise.reject(new Error("offline")));
    await typeCode(user, TOKEN_1);

    expect(within(screen.getByRole("status")).getByText("ENTRA")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/1 da sincronizzare/i)).toBeInTheDocument());
  });

  it("empties the outbox once the server confirms the scans", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByLabelText(/codice/i)).toBeInTheDocument());

    mockFetch.mockImplementation((input: string | URL) => {
      const url = String(input);
      if (url.includes("/checkin")) {
        return respondJson({ results: [{ token: TOKEN_1, status: "ok" }], saved: 1 });
      }
      return respondJson(guestlistResponse);
    });

    await typeCode(user, TOKEN_1);

    await waitFor(() => expect(screen.queryByText(/da sincronizzare/i)).not.toBeInTheDocument());
  });

  it("survives a reload mid-shift: the list comes back from the device", async () => {
    const { unmount } = render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());
    unmount();

    mockFetch.mockImplementation(() => Promise.reject(new Error("offline")));
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);

    expect(await screen.findByText(/2 in lista/i)).toBeInTheDocument();
  });
});

describe("DoorScanner — camera on any phone", () => {
  it("does not tell the door staff to change browser: the fallback reader ships with the app", async () => {
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByLabelText(/codice/i)).toBeInTheDocument());
    expect(screen.queryByText(/Chrome/i)).not.toBeInTheDocument();
  });

  it("explains itself when the camera is unavailable, and keeps the manual field usable", async () => {
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    expect(await screen.findByText(/fotocamera/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/codice/i)).toBeInTheDocument();
  });
});

describe("DoorScanner — the camera loop", () => {
  const PASS_1 = `https://blacksheep-community.com/pass/${TOKEN_1}`;
  const PASS_2 = `https://blacksheep-community.com/pass/${TOKEN_2}`;
  // Nobody has walked in yet: both guests are valid for the camera to let through.
  const freshList = {
    ...guestlistResponse,
    guests: guestlistResponse.guests.map((guest) => ({ ...guest, attendedAt: null })),
  };

  const stopTrack = vi.fn();
  const fakeStream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
  const getUserMedia = vi.fn<(constraints?: MediaStreamConstraints) => Promise<MediaStream>>();

  // requestAnimationFrame is driven by hand: one runFrames(1) is one camera frame.
  let pendingFrames: { id: number; callback: FrameRequestCallback }[] = [];
  let nextFrameId = 0;
  let now = 0;

  beforeEach(() => {
    now = 10_000;
    pendingFrames = [];
    nextFrameId = 0;
    stopTrack.mockClear();
    detectMock.mockReset();
    detectMock.mockResolvedValue(null);
    getUserMedia.mockReset();
    getUserMedia.mockResolvedValue(fakeStream);

    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia },
      configurable: true,
    });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(Date, "now").mockImplementation(() => now);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      pendingFrames.push({ id: ++nextFrameId, callback });
      return nextFrameId;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      pendingFrames = pendingFrames.filter((frame) => frame.id !== id);
    });

    mockFetch.mockImplementation((input: string | URL) => {
      const url = String(input);
      if (url.includes("/guestlist")) return respondJson(freshList);
      if (url.includes("/checkin")) return respondJson({ results: [], saved: 0 });
      throw new Error(`Unexpected fetch: ${url}`);
    });
  });

  afterEach(() => {
    // Unmount while the stubs are still in place, then put the real ones back.
    cleanup();
    vi.restoreAllMocks();
    delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
  });

  async function runFrames(count: number, stepMs = 16) {
    for (let i = 0; i < count; i++) {
      await act(async () => {
        now += stepMs;
        pendingFrames.splice(0).forEach(({ callback }) => callback(now));
        // Let detect() settle and the loop schedule the next frame.
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
  }

  async function startCamera() {
    const view = render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());
    await waitFor(() => expect(pendingFrames.length).toBeGreaterThan(0));
    return view;
  }

  const status = () => within(screen.getByRole("status"));
  const checkinPosts = () =>
    mockFetch.mock.calls.filter(
      ([url, init]) => String(url).includes("/checkin") && init?.method === "POST",
    );

  it("lets the guest in once, however many frames the same QR stays in view", async () => {
    detectMock.mockResolvedValue(PASS_1);
    await startCamera();

    await runFrames(10);

    expect(status().getByText("ENTRA")).toBeInTheDocument();
    expect(status().queryByText(/gi[àa] entrato/i)).toBeNull();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(checkinPosts()).toHaveLength(1);
  });

  it("keeps the green screen while the same QR is held steady well past the grace window", async () => {
    detectMock.mockResolvedValue(PASS_1);
    await startCamera();

    await runFrames(20, 500); // ten seconds of the same code in front of the lens

    expect(status().getByText("ENTRA")).toBeInTheDocument();
    expect(status().queryByText(/gi[àa] entrato/i)).toBeNull();
    expect(checkinPosts()).toHaveLength(1);
  });

  it("stops the same pass once it left the frame for good: that is a second person", async () => {
    detectMock.mockResolvedValue(PASS_1);
    await startCamera();
    await runFrames(3);
    expect(status().getByText("ENTRA")).toBeInTheDocument();

    detectMock.mockResolvedValue(null);
    await runFrames(5, 1000); // five seconds with nothing in front of the lens
    detectMock.mockResolvedValue(PASS_1);
    await runFrames(1);

    expect(status().getByText(/gi[àa] entrato/i)).toBeInTheDocument();
  });

  it("does not flip a guest to already-inside when the QR blinks out and back within seconds", async () => {
    detectMock.mockResolvedValue(PASS_1);
    await startCamera();
    await runFrames(3);

    detectMock.mockResolvedValue(null);
    await runFrames(2, 1000); // out of view long enough for the gate, not for the grace window
    detectMock.mockResolvedValue(PASS_1);
    await runFrames(1);

    expect(status().getByText("ENTRA")).toBeInTheDocument();
    expect(status().queryByText(/gi[àa] entrato/i)).toBeNull();
  });

  it("lets in a second, different pass right after the first", async () => {
    detectMock.mockResolvedValue(PASS_1);
    await startCamera();
    await runFrames(2);
    expect(status().getByText("ENTRA")).toBeInTheDocument();
    expect(screen.getByText("mario.rossi@test.com")).toBeInTheDocument();

    detectMock.mockResolvedValue(PASS_2);
    await runFrames(2);

    expect(status().getByText("ENTRA")).toBeInTheDocument();
    expect(screen.getByText("giulia@test.com")).toBeInTheDocument();
    expect(screen.getByText(/2 entrati/i)).toBeInTheDocument();
  });

  describe("when the guest list changes under a QR held in view", () => {
    const stale = { ...freshList, guests: [freshList.guests[1]] }; // Mario signed up after the download

    function serveGuestlist(list: typeof freshList) {
      mockFetch.mockImplementation((input: string | URL) => {
        const url = String(input);
        if (url.includes("/guestlist")) return respondJson(list);
        if (url.includes("/checkin")) return respondJson({ results: [], saved: 0 });
        throw new Error(`Unexpected fetch: ${url}`);
      });
    }

    async function startWithList(list: typeof freshList, expectedCount: RegExp) {
      serveGuestlist(list);
      render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
      await waitFor(() => expect(screen.getByText(expectedCount)).toBeInTheDocument());
      await waitFor(() => expect(pendingFrames.length).toBeGreaterThan(0));
    }

    it("judges a pass again after the list refresh: a late sign-up is not frozen out", async () => {
      const user = userEvent.setup();
      detectMock.mockResolvedValue(PASS_1);
      await startWithList(stale, /1 in lista/i);
      await runFrames(3);
      expect(status().getByText("NON È IN LISTA")).toBeInTheDocument();

      serveGuestlist(freshList);
      await user.click(screen.getByRole("button", { name: /aggiorna la lista/i }));
      await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());
      await runFrames(1); // the very same QR, never moved from in front of the lens

      expect(status().getByText("ENTRA")).toBeInTheDocument();
      expect(screen.getByText("mario.rossi@test.com")).toBeInTheDocument();
    });

    it("does not re-read a pass that was already let in when the list is refreshed", async () => {
      const user = userEvent.setup();
      detectMock.mockResolvedValue(PASS_1);
      await startWithList(freshList, /2 in lista/i);
      await runFrames(10, 500); // five seconds on the same code: well past the grace window
      expect(status().getByText("ENTRA")).toBeInTheDocument();

      // Someone else signed up meanwhile, so the new list is visibly in place
      // before the next frame is read.
      const latecomerId = "33333333-3333-4333-8333-333333333333";
      serveGuestlist({
        ...freshList,
        guests: [
          ...freshList.guests,
          {
            ...freshList.guests[0],
            registrationId: latecomerId,
            token: signCheckinToken(latecomerId, SECRET),
            name: "Luca",
            email: "luca@test.com",
          },
        ],
      });
      await user.click(screen.getByRole("button", { name: /aggiorna la lista/i }));
      await waitFor(() => expect(screen.getByText(/3 in lista/i)).toBeInTheDocument());
      await runFrames(1);

      expect(status().getByText("ENTRA")).toBeInTheDocument();
      expect(status().queryByText(/gi[àa] entrato/i)).toBeNull();
      expect(checkinPosts()).toHaveLength(1);
    });
  });

  it("switches the camera off when the screen closes before the permission answer arrives", async () => {
    const grants: ((stream: MediaStream) => void)[] = [];
    getUserMedia.mockImplementation(
      () => new Promise<MediaStream>((resolve) => grants.push(resolve)),
    );
    const { unmount } = render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());

    unmount();
    await act(async () => {
      grants.forEach((grant) => grant(fakeStream));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(stopTrack).toHaveBeenCalledTimes(grants.length);
    expect(grants.length).toBeGreaterThan(0);
  });

  it("ignores a frame that finishes decoding after the screen closed", async () => {
    let finishDecoding!: (value: string | null) => void;
    detectMock.mockImplementation(
      () => new Promise<string | null>((resolve) => (finishDecoding = resolve)),
    );
    const { unmount } = await startCamera();
    await runFrames(1); // the loop is now waiting on detect()

    unmount();
    await act(async () => {
      finishDecoding(PASS_1);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(localStorage.getItem(`bs.door.${EVENT_ID}.in`)).toBeNull();
    expect(localStorage.getItem(`bs.door.${EVENT_ID}.queue`)).toBeNull();
  });
});

describe("DoorScanner — firma (F5, B11, B14, F12)", () => {
  it("vibrates with the ENTRA pattern and shows the seal on a good scan", async () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    const user = userEvent.setup();
    const { container } = render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());

    await typeCode(user, TOKEN_1);

    expect(within(screen.getByRole("status")).getByText("ENTRA")).toBeInTheDocument();
    expect(container.querySelector("[data-seal='ok']")).toBeInTheDocument();
    expect(vibrate).toHaveBeenCalledTimes(1);
    Object.defineProperty(navigator, "vibrate", { value: undefined, configurable: true });
  });

  it("turns a failed list download into a banner with a retry action", async () => {
    mockFetch.mockImplementation(() => Promise.reject(new Error("offline")));
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent(/lista non aggiornata/i);

    mockFetch.mockImplementation((input: string | URL) => {
      const url = String(input);
      if (url.includes("/guestlist")) return respondJson(guestlistResponse);
      return respondJson({ results: [], saved: 0 });
    });
    await user.click(within(banner).getByRole("button", { name: /riprova/i }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(screen.getByText(/2 in lista/i)).toBeInTheDocument();
  });

  it("offers the 'Pronti per la porta' checklist", async () => {
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByText(/2 in lista/i)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /pronti per la porta/i })).toBeInTheDocument();
  });
});
