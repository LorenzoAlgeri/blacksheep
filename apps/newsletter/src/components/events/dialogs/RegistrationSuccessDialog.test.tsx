import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { RegistrationSuccessDialog } from "./RegistrationSuccessDialog";

beforeEach(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute("open", "");
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute("open");
    };
  }
});

afterEach(() => {
  cleanup();
});

const baseProps = {
  open: true,
  onClose: vi.fn(),
  eventTitle: "BLACK SHEEP — Monday Club Night",
  eventDate: "2026-05-15T19:00:00Z",
  eventVenue: "11 Clubroom — Corso Como",
};

describe("RegistrationSuccessDialog", () => {
  it("renders heading 'CI SEI' and event title when open", () => {
    render(<RegistrationSuccessDialog {...baseProps} />);
    expect(screen.getByRole("heading", { name: /CI SEI/i })).toBeInTheDocument();
    expect(screen.getByText(/BLACK SHEEP — Monday Club Night/)).toBeInTheDocument();
  });

  it("formats and renders the event date in it-IT", () => {
    render(<RegistrationSuccessDialog {...baseProps} />);
    expect(screen.getByText(/15.*mag.*2026/i)).toBeInTheDocument();
  });

  it("renders the venue when provided", () => {
    render(<RegistrationSuccessDialog {...baseProps} />);
    expect(screen.getByText("11 Clubroom — Corso Como")).toBeInTheDocument();
  });

  it("does not render when open=false (showModal not called)", () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
    render(<RegistrationSuccessDialog {...baseProps} open={false} />);
    expect(showModal).not.toHaveBeenCalled();
    showModal.mockRestore();
  });

  it("calls onClose when 'Chiudi' button is clicked", () => {
    const onClose = vi.fn();
    render(<RegistrationSuccessDialog {...baseProps} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: /Chiudi/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("escapes HTML in eventTitle (React default escaping)", () => {
    render(<RegistrationSuccessDialog {...baseProps} eventTitle="<script>alert('xss')</script>" />);
    // The literal string is rendered as text; querying by exact text proves
    // it was NOT interpreted as HTML
    expect(screen.getByText("<script>alert('xss')</script>")).toBeInTheDocument();
    // And there is no actual <script> element in the document
    expect(document.querySelector("script")).toBeNull();
  });

  // The screenshot of this dialog is what some people show at the door instead
  // of the pass. Without a name on it, one screenshot works for a whole group.
  it("shows the guest's name so the screenshot is tied to a person", () => {
    render(<RegistrationSuccessDialog {...baseProps} guestName="Lorenzo Algeri" />);
    expect(screen.getByText(/Lorenzo Algeri/)).toBeInTheDocument();
  });

  it("marks the name as the name on the list, not just loose text", () => {
    render(<RegistrationSuccessDialog {...baseProps} guestName="Lorenzo Algeri" />);
    expect(screen.getByText(/a nome di/i)).toBeInTheDocument();
  });

  it("renders normally when the name is missing (legacy subscribers have none)", () => {
    render(<RegistrationSuccessDialog {...baseProps} guestName={null} />);
    expect(screen.getByRole("heading", { name: /CI SEI/i })).toBeInTheDocument();
    expect(screen.queryByText(/a nome di/i)).toBeNull();
  });

  it("does not treat an empty name as a name", () => {
    render(<RegistrationSuccessDialog {...baseProps} guestName="   " />);
    expect(screen.queryByText(/a nome di/i)).toBeNull();
  });

  it("escapes HTML in guestName", () => {
    render(<RegistrationSuccessDialog {...baseProps} guestName="<img src=x onerror=1>" />);
    expect(screen.getByText(/<img src=x onerror=1>/)).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });

  // Lorenzo, 2026-09-20: the pass must be reachable from here too, not only
  // from the email — people close the tab before the email lands.
  it("offers the pass download when a pass link is available", () => {
    render(
      <RegistrationSuccessDialog
        {...baseProps}
        passUrl="https://x.test/api/events/pass?pass=BS1.aaa.bbb"
      />,
    );
    const link = screen.getByRole("link", { name: /scarica il pass/i });
    expect(link).toHaveAttribute("href", "https://x.test/api/events/pass?pass=BS1.aaa.bbb");
  });

  it("hides the pass button when there is no pass link", () => {
    render(<RegistrationSuccessDialog {...baseProps} passUrl={null} />);
    expect(screen.queryByRole("link", { name: /scarica il pass/i })).toBeNull();
  });

  it("tells people to save the pass, because the club has no signal", () => {
    render(<RegistrationSuccessDialog {...baseProps} passUrl="https://x.test/p" />);
    expect(screen.getByText(/rete|salva/i)).toBeInTheDocument();
  });

  it("links DialogHeader to aria-labelledby and DialogContent to aria-describedby", () => {
    render(<RegistrationSuccessDialog {...baseProps} />);
    const dialog = screen.getByRole("dialog");
    const labelledBy = dialog.getAttribute("aria-labelledby");
    const describedBy = dialog.getAttribute("aria-describedby");
    expect(labelledBy).toBeTruthy();
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)).not.toBeNull();
    expect(document.getElementById(describedBy!)).not.toBeNull();
  });
});

describe("RegistrationSuccessDialog — firma", () => {
  const VALID_PASS =
    "https://x.test/newsletter/api/events/pass?pass=BS1.aaaaaaaaaaaaaaaaaaaaaa.bbbbbbbbbbbbbbbb";

  it("F7: the «CI SEI» title decodes, its accessible name stays «CI SEI»", () => {
    const { container } = render(<RegistrationSuccessDialog {...baseProps} />);
    expect(screen.getByRole("heading", { name: "CI SEI" })).toBeInTheDocument();
    expect(container.querySelector(".firma-scramble")).not.toBeNull();
  });

  it("F6: previews the pass as a ticket with its QR when the pass link carries a pass token", () => {
    render(<RegistrationSuccessDialog {...baseProps} passUrl={VALID_PASS} />);
    expect(screen.getByRole("img", { name: /qr del pass/i })).toBeInTheDocument();
    // The download stays available next to the preview.
    expect(screen.getByRole("link", { name: /scarica il pass/i })).toBeInTheDocument();
  });

  it("F6: no ticket preview without a pass token", () => {
    render(<RegistrationSuccessDialog {...baseProps} passUrl="https://x.test/p" />);
    expect(screen.queryByRole("img", { name: /qr del pass/i })).toBeNull();
  });
});
