import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { PassTicket } from "./PassTicket";

const QR = "https://bs.example.com/newsletter/pass/BS1.aaaaaaaaaaaaaaaaaaaaaa.bbbbbbbbbbbbbbbb";

function setReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  sessionStorage.clear();
  setReducedMotion(false);
});
afterEach(() => cleanup());

describe("PassTicket (F6 / F17 / G2)", () => {
  it("shows a scannable QR with an accessible name from the very first render", () => {
    render(<PassTicket qrValue={QR} day="15" month="MAG" />);
    const qr = screen.getByRole("img", { name: /qr del pass/i });
    expect(qr.querySelector("path")?.getAttribute("d")).toMatch(/^M\d+ \d+h1v1h-1z/);
  });

  it("rests flat: no tilt until the pointer moves, and it returns flat when it leaves", () => {
    const { container } = render(<PassTicket qrValue={QR} day="15" month="MAG" />);
    const ticket = container.querySelector<HTMLElement>("[data-pass-ticket]")!;
    expect(ticket.style.getPropertyValue("--bs-tilt-x")).toBe("");

    ticket.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 200,
        height: 300,
        right: 200,
        bottom: 300,
        x: 0,
        y: 0,
      }) as DOMRect;
    fireEvent.pointerMove(ticket, { clientX: 200, clientY: 0 });
    const rx = parseFloat(ticket.style.getPropertyValue("--bs-tilt-x"));
    const ry = parseFloat(ticket.style.getPropertyValue("--bs-tilt-y"));
    expect(Math.abs(rx)).toBeLessThanOrEqual(6);
    expect(Math.abs(ry)).toBeLessThanOrEqual(6);
    expect(Math.abs(ry)).toBeGreaterThan(0);

    fireEvent.pointerLeave(ticket);
    expect(ticket.style.getPropertyValue("--bs-tilt-x")).toBe("0deg");
    expect(ticket.style.getPropertyValue("--bs-tilt-y")).toBe("0deg");
  });

  it("never tilts with reduced motion", () => {
    setReducedMotion(true);
    const { container } = render(<PassTicket qrValue={QR} day="15" month="MAG" />);
    const ticket = container.querySelector<HTMLElement>("[data-pass-ticket]")!;
    ticket.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 200,
        height: 300,
        right: 200,
        bottom: 300,
        x: 0,
        y: 0,
      }) as DOMRect;
    fireEvent.pointerMove(ticket, { clientX: 200, clientY: 0 });
    expect(ticket.style.getPropertyValue("--bs-tilt-y")).toBe("");
  });

  it("F17: the details veil plays once per pass, then is skipped", () => {
    const first = render(<PassTicket qrValue={QR} day="15" month="MAG" />);
    const veil = first.container.querySelector<HTMLElement>("[data-pass-veil]")!;
    expect(veil).toHaveAttribute("aria-hidden", "true");
    expect(veil.dataset.skip).toBeUndefined();
    first.unmount();

    const second = render(<PassTicket qrValue={QR} day="15" month="MAG" />);
    expect(second.container.querySelector<HTMLElement>("[data-pass-veil]")!.dataset.skip).toBe(
      "true",
    );
  });

  it("carries the brand stickers", () => {
    const { container } = render(<PassTicket qrValue={QR} day="15" month="MAG" />);
    expect(container.querySelectorAll("svg.bs-sticker").length).toBeGreaterThanOrEqual(2);
  });
});
