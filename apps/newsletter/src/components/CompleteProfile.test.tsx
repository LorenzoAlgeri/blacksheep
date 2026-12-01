import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CompleteProfile } from "./CompleteProfile";

const TOKEN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

beforeEach(() => {
  mockFetch.mockReset();
  mockFetch.mockResolvedValue({ ok: true, json: async () => ({ success: true }) } as Response);
});

afterEach(() => cleanup());

describe("CompleteProfile", () => {
  it("says why the number is worth leaving", () => {
    render(<CompleteProfile token={TOKEN} />);
    expect(screen.getByText(/sera|serata|ultimo momento/i)).toBeInTheDocument();
  });

  it("sends the normalized phone", async () => {
    const user = userEvent.setup();
    render(<CompleteProfile token={TOKEN} />);

    await user.type(screen.getByLabelText(/telefono/i), "333 123 4567");
    await user.click(screen.getByRole("button", { name: /salva/i }));

    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body).toMatchObject({ token: TOKEN, phone: "+393331234567" });
  });

  it("sends the instagram handle without the @", async () => {
    const user = userEvent.setup();
    render(<CompleteProfile token={TOKEN} />);

    await user.type(screen.getByLabelText(/instagram/i), "@Mario.Rossi");
    await user.click(screen.getByRole("button", { name: /salva/i }));

    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.instagram).toBe("mario.rossi");
  });

  it("refuses to submit an empty form", async () => {
    const user = userEvent.setup();
    render(<CompleteProfile token={TOKEN} />);

    await user.click(screen.getByRole("button", { name: /salva/i }));

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("flags an unparsable phone before bothering the server", async () => {
    const user = userEvent.setup();
    render(<CompleteProfile token={TOKEN} />);

    await user.type(screen.getByLabelText(/telefono/i), "123");
    await user.click(screen.getByRole("button", { name: /salva/i }));

    expect(mockFetch).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/numero/i);
  });

  it("confirms once saved and stops offering the form", async () => {
    const user = userEvent.setup();
    render(<CompleteProfile token={TOKEN} />);

    await user.type(screen.getByLabelText(/telefono/i), "3331234567");
    await user.click(screen.getByRole("button", { name: /salva/i }));

    expect(await screen.findByText(/salvato|grazie/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /salva/i })).not.toBeInTheDocument();
  });

  it("keeps the form usable when the save fails", async () => {
    mockFetch.mockResolvedValue({ ok: false, json: async () => ({ error: "boom" }) } as Response);
    const user = userEvent.setup();
    render(<CompleteProfile token={TOKEN} />);

    await user.type(screen.getByLabelText(/telefono/i), "3331234567");
    await user.click(screen.getByRole("button", { name: /salva/i }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /salva/i })).toBeInTheDocument();
  });
});

describe("CompleteProfile — B15 one step", () => {
  it("confirms phone then Instagram one at a time, in place, without moving the rest", async () => {
    const user = userEvent.setup();
    render(<CompleteProfile token={TOKEN} />);
    const intro = screen.getByText(/sera|serata|ultimo momento/i);

    await user.type(screen.getByLabelText(/telefono/i), "3331234567");
    await user.type(screen.getByLabelText(/instagram/i), "@mario.rossi");
    await user.click(screen.getByRole("button", { name: /salva/i }));

    const phoneRow = await screen.findByText("+393331234567");
    const igRow = screen.getByText("@mario.rossi");
    const phoneItem = phoneRow.closest<HTMLElement>("[data-field]")!;
    const igItem = igRow.closest<HTMLElement>("[data-field]")!;
    expect(phoneItem.dataset.field).toBe("phone");
    expect(igItem.dataset.field).toBe("instagram");
    expect(phoneItem.style.getPropertyValue("--row-i")).toBe("0");
    expect(igItem.style.getPropertyValue("--row-i")).toBe("1");
    // The intro copy is the same node: nothing above the rows was replaced.
    expect(screen.getByText(/sera|serata|ultimo momento/i)).toBe(intro);
  });

  it("B10: shakes the phone field on an invalid number and keeps it", async () => {
    const user = userEvent.setup();
    render(<CompleteProfile token={TOKEN} />);
    const input = screen.getByLabelText(/telefono/i);
    await user.type(input, "123");
    await user.click(screen.getByRole("button", { name: /salva/i }));
    expect(input).toHaveClass("firma-shake");
    expect(input).toHaveValue("123");
  });
});
