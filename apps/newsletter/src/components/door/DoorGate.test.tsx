import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { signDoorToken } from "@/lib/door-token";
import { signCheckinToken } from "@/lib/qr-token";
import { DoorScanner } from "@/components/admin/DoorScanner";
import { DoorGate } from "./DoorGate";

const SECRET = "test-signing-secret-at-least-32-chars-long";
const EVENT = "55555555-5555-4555-8555-555555555555";
const REG = "11111111-1111-4111-8111-111111111111";
const PASS = signCheckinToken(REG, SECRET);
const link = (expires: string) =>
  signDoorToken({ eventId: EVENT, expiresAt: new Date(expires) }, SECRET);
const LINK = link("2027-01-05T16:00:00Z");
const NEW_LINK = link("2027-01-05T18:00:00Z");

const guest = {
  registrationId: REG,
  token: PASS,
  name: "Mario Rossi",
  gender: null,
  email: null,
  registrationsCount: null,
  attendanceCount: null,
  attendedAt: null,
};
const list = {
  event: { title: "Monday Night", eventDate: "2027-01-04T22:00:00Z" },
  guests: [guest],
};

type Reply = { status: number; body: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
const refused = (status: number, code: string): Reply => ({ status, body: { error: "x", code } });

let replies: { guestlist: Reply; checkin: Reply };
const mockFetch = vi.fn((input: string | URL, ..._rest: [RequestInit?]) => {
  const { status, body } = String(input).includes("/checkin") ? replies.checkin : replies.guestlist;
  return Promise.resolve({ ok: status < 400, status, json: async () => body } as Response);
});
vi.stubGlobal("fetch", mockFetch);
const calls = (path: string) => mockFetch.mock.calls.filter(([url]) => String(url).includes(path));

beforeEach(() => {
  localStorage.clear();
  mockFetch.mockClear();
  replies = { guestlist: ok(list), checkin: ok({ results: [{ token: PASS, status: "ok" }] }) };
  window.location.hash = LINK;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function scan() {
  const user = userEvent.setup();
  await user.click(await screen.findByLabelText(/codice/i));
  await user.paste(PASS);
  await user.click(screen.getByRole("button", { name: /controlla/i }));
}

describe("the door page", () => {
  it("opens tonight's scanner from the link alone", async () => {
    render(<DoorGate />);
    expect(await screen.findByRole("heading", { name: "Monday Night" })).toBeInTheDocument();
    expect(screen.getByText(/1 in lista/i)).toBeInTheDocument();
  });

  it("sends the code in a header, never in the address, and never calls the admin API", async () => {
    render(<DoorGate />);
    await scan();
    await waitFor(() => expect(calls("/api/door/checkin")).toHaveLength(1));
    for (const [url, init] of mockFetch.mock.calls) {
      expect(String(url)).not.toContain("DP1");
      expect(String(url)).not.toContain("/admin/");
      expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${LINK}`);
    }
  });

  it("asks for a proper link when the address has no code", async () => {
    window.location.hash = "";
    render(<DoorGate />);
    expect(await screen.findByRole("heading", { name: /link non valido/i })).toBeInTheDocument();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it.each([
    [401, "invalid", /link non valido/i],
    [401, "expired", /link scaduto/i],
    [403, "closed", /serata chiusa/i],
  ])("explains a %s %s and takes the scanner away", async (status, code, title) => {
    replies.guestlist = refused(status, code);
    render(<DoorGate />);
    expect(await screen.findByRole("heading", { name: title })).toBeInTheDocument();
    expect(screen.queryByLabelText(/codice/i)).not.toBeInTheDocument();
  });

  it("wipes the names from the phone once the link is over", async () => {
    const { unmount } = render(<DoorGate />);
    await screen.findByText(/1 in lista/i);
    expect(JSON.stringify({ ...localStorage })).toContain("Mario Rossi");
    unmount();

    replies.guestlist = refused(401, "expired");
    render(<DoorGate />);
    await screen.findByRole("heading", { name: /link scaduto/i });
    expect(JSON.stringify({ ...localStorage })).not.toContain("Mario Rossi");
  });

  it("does not lose entries refused mid-shift: a new link on the same phone sends them", async () => {
    replies.checkin = refused(401, "expired");
    render(<DoorGate />);
    await scan();
    await screen.findByRole("heading", { name: /link scaduto/i });
    expect(screen.getByRole("alert")).toHaveTextContent(/1 ingresso non è stato salvato/i);

    // Same page, only the part after "#" changes: the browser does not reload.
    replies.checkin = ok({ results: [{ token: PASS, status: "ok" }] });
    mockFetch.mockClear();
    act(() => {
      window.location.hash = NEW_LINK;
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    await screen.findByRole("heading", { name: "Monday Night" });
    await waitFor(() => expect(calls("/checkin")).toHaveLength(1));
    expect(String(calls("/checkin")[0][1]?.body)).toContain(PASS);
    await waitFor(() => expect(screen.queryByText(/da sincronizzare/i)).not.toBeInTheDocument());
  });

  it("points to reopening the night when it was closed with entries still here", async () => {
    replies.checkin = refused(403, "closed");
    render(<DoorGate />);
    await scan();
    await screen.findByRole("heading", { name: /serata chiusa/i });
    // No new link can be made for an archived night: that advice would be a dead end.
    expect(screen.getByRole("alert")).toHaveTextContent(/riaperta, ricarica questa pagina/i);
    expect(screen.getByRole("alert")).not.toHaveTextContent(/uno nuovo/i);
  });

  it("tells the door that a dead signal is not a problem", async () => {
    render(<DoorGate />);
    expect(await screen.findByText(/anche senza segnale/i)).toBeInTheDocument();
  });

  it("says the list never arrived, instead of turning everyone away in silence", async () => {
    replies.guestlist = { status: 500, body: {} };
    render(<DoorGate />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/lista non scaricata/i);
  });
});

describe("DoorScanner — when the server does not take the entries", () => {
  it("retries on its own, without waiting for the next guest", async () => {
    replies.checkin = { status: 500, body: {} };
    render(<DoorScanner eventId={EVENT} eventTitle="Monday Night" />);
    await screen.findByText(/1 in lista/i);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByLabelText(/codice/i));
    await user.paste(PASS);
    await user.click(screen.getByRole("button", { name: /controlla/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/riprovo da solo/i);
    expect(calls("/checkin")).toHaveLength(1);

    replies.checkin = ok({ results: [{ token: PASS, status: "ok" }] });
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(calls("/checkin")).toHaveLength(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/da sincronizzare/i)).not.toBeInTheDocument();
  });

  it("tells an admin whose session ended to log in again, and keeps the entry", async () => {
    replies.checkin = { status: 401, body: { error: "Non autorizzato" } };
    render(<DoorScanner eventId={EVENT} eventTitle="Monday Night" />);
    await screen.findByText(/1 in lista/i);
    await scan();
    expect(await screen.findByRole("link", { name: /accedi di nuovo/i })).toHaveAttribute(
      "href",
      expect.stringContaining("/admin/login?callbackUrl="),
    );
    expect(screen.getByText(/1 da sincronizzare/i)).toBeInTheDocument();
    expect(localStorage.getItem(`bs.door.${EVENT}.queue`)).toContain(PASS);
  });
});
