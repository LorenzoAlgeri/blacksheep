import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DoorScanner } from "./DoorScanner";
import { signCheckinToken } from "@/lib/qr-token";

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
      attendedAt: null,
    },
    {
      registrationId: REG_2,
      token: TOKEN_2,
      name: "Giulia",
      gender: "female",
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
  await user.type(screen.getByLabelText(/codice/i), code);
  await user.click(screen.getByRole("button", { name: /controlla/i }));
}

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
    expect(screen.getByRole("status")).toHaveTextContent(/entra/i);
  });

  it("blocks the second scan of the same pass", async () => {
    const user = userEvent.setup();
    render(<DoorScanner eventId={EVENT_ID} eventTitle="Monday Night" />);
    await waitFor(() => expect(screen.getByLabelText(/codice/i)).toBeInTheDocument());

    await typeCode(user, TOKEN_1);
    await typeCode(user, TOKEN_1);

    expect(screen.getByRole("status")).toHaveTextContent(/gi[àa] entrat/i);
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

    expect(screen.getByRole("status")).toHaveTextContent(/entra/i);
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
