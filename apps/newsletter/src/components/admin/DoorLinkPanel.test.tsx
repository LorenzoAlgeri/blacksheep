import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DoorLinkPanel } from "./DoorLinkPanel";

const EVENT = "55555555-5555-4555-8555-555555555555";
const URL_ = "https://newsletter.example.com/newsletter/porta#DP1.a.b.c";
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);
const reply = (status: number, body: unknown) =>
  mockFetch.mockResolvedValue({ ok: status < 400, status, json: async () => body } as Response);

beforeEach(() => {
  mockFetch.mockReset();
  reply(201, { url: URL_, expiresAt: "2027-01-05T16:00:00.000Z" });
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "share");
});

const create = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: /crea il link/i }));

describe("DoorLinkPanel", () => {
  it("creates the link for the chosen closing time and says until when it works", async () => {
    const user = userEvent.setup();
    render(<DoorLinkPanel eventId={EVENT} />);
    expect(screen.getByLabelText(/fine serata/i)).toHaveValue("05:00");
    await create(user);

    expect(await screen.findByLabelText(/link per la porta/i)).toHaveValue(URL_);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toContain(`/api/admin/events/${EVENT}/door-link`);
    expect(JSON.parse(init.body)).toEqual({ endTime: "05:00" });
    // 16:00 UTC is 17:00 in Milan
    expect(screen.getByRole("status")).toHaveTextContent(/05 gen 2027.*17:00/i);
  });

  it("copies the link and confirms it", async () => {
    const user = userEvent.setup();
    render(<DoorLinkPanel eventId={EVENT} />);
    await create(user);
    await user.click(await screen.findByRole("button", { name: /copia/i }));
    expect(await navigator.clipboard.readText()).toBe(URL_);
    expect(await screen.findByRole("button", { name: /copiato/i })).toBeInTheDocument();
  });

  it("offers the phone's share sheet only where it exists", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    const user = userEvent.setup();
    render(<DoorLinkPanel eventId={EVENT} />);
    await create(user);
    await user.click(await screen.findByRole("button", { name: /condividi/i }));
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: URL_ }));
  });

  it("throws away a link made for another closing time", async () => {
    const user = userEvent.setup();
    render(<DoorLinkPanel eventId={EVENT} />);
    await create(user);
    await screen.findByLabelText(/link per la porta/i);
    await user.clear(screen.getByLabelText(/fine serata/i));
    expect(screen.queryByLabelText(/link per la porta/i)).not.toBeInTheDocument();
  });

  it("shows the server's reason when it refuses", async () => {
    reply(409, { error: "Questa serata è già finita." });
    const user = userEvent.setup();
    render(<DoorLinkPanel eventId={EVENT} />);
    await create(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Questa serata è già finita.");
  });

  it("does not hang when there is no network", async () => {
    mockFetch.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();
    render(<DoorLinkPanel eventId={EVENT} />);
    await create(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(/rete/i);
    expect(screen.getByRole("button", { name: /crea il link/i })).toBeEnabled();
  });
});
