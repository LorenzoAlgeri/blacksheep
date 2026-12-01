import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EventRegistrationFlow } from "./EventRegistrationFlow";
import type { EventCardData } from "./EventCard";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const mockEvent: EventCardData = {
  id: "00000000-0000-0000-0000-000000000001",
  slug: "test-night",
  title: "Test Night",
  event_date: "2026-05-09T22:00:00Z",
  venue: "11 Clubroom",
  description: null,
  capacity: null,
};

function makeResponse(body: unknown, ok = true) {
  return { ok, status: ok ? 200 : 500, json: async () => body };
}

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
  mockFetch.mockReset();
});

afterEach(() => {
  cleanup();
});

async function fillAndSubmitForm(email = "user@example.com") {
  await userEvent.type(screen.getByLabelText(/^Email$/i), email);
  await userEvent.type(screen.getByLabelText(/Conferma email/i), email);
  fireEvent.click(screen.getByRole("button", { name: /Entra in lista/i }));
}

describe("EventRegistrationFlow", () => {
  it("renders the registration form dialog when mounted", () => {
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Email$/i)).toBeInTheDocument();
  });

  it("shows RegistrationSuccessDialog on 'registered' response", async () => {
    mockFetch.mockResolvedValueOnce(
      makeResponse({
        status: "registered",
        eventTitle: "Test Night",
        eventDate: "2026-05-09T22:00:00Z",
      }),
    );
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);
    await fillAndSubmitForm();
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /CI SEI/i })).toBeInTheDocument();
    });
  });

  it("shows PendingConfirmationDialog on 'pending_subscriber' response", async () => {
    mockFetch.mockResolvedValueOnce(
      makeResponse({ status: "pending_subscriber", message: "Conferma prima" }),
    );
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);
    await fillAndSubmitForm();
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /CONFERMA L.+EMAIL/i })).toBeInTheDocument();
    });
  });

  it("shows AlreadyRegisteredDialog on 'already_registered' response", async () => {
    mockFetch.mockResolvedValueOnce(
      makeResponse({
        status: "already_registered",
        message: "Già iscritto",
        eventTitle: "Test Night",
        eventDate: "2026-05-09T22:00:00Z",
      }),
    );
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);
    await fillAndSubmitForm();
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /GIÀ DENTRO/i })).toBeInTheDocument();
    });
  });

  it("shows NoSubscriberDialog inline form on 'no_subscriber' response", async () => {
    mockFetch.mockResolvedValueOnce(
      makeResponse({ status: "no_subscriber", message: "Iscriviti prima" }),
    );
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);
    await fillAndSubmitForm();
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /ISCRIVITI E ENTRA IN LISTA/i }),
      ).toBeInTheDocument();
    });
  });

  it("shows inline error on API error response", async () => {
    mockFetch.mockResolvedValueOnce(makeResponse({ error: "Errore interno." }, false));
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);
    await fillAndSubmitForm();
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Errore interno.");
    });
    expect(screen.getByLabelText(/^Email$/i)).toBeInTheDocument();
  });

  it("shows NoSubscriberDialog success state on 'pending_confirmation'", async () => {
    // First: no_subscriber, then registerAndSubscribe → pending_confirmation
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "no_subscriber", message: "Iscriviti prima" }))
      .mockResolvedValueOnce(makeResponse({ status: "pending_confirmation" }));
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);
    await fillAndSubmitForm();
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /ISCRIVITI E ENTRA IN LISTA/i }),
      ).toBeInTheDocument();
    });

    // Fill out the inline form — the phone is required since Fase 0
    await userEvent.type(screen.getByLabelText(/Telefono/i), "333 123 4567");
    fireEvent.click(screen.getByRole("radio", { name: /Donna/i }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /ISCRIVITI E ENTRA IN LISTA/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /CONTROLLA LA TUA EMAIL/i })).toBeInTheDocument();
    });
  });

  it("shows ContactHelpDialog from PendingConfirmationDialog Scrivici button", async () => {
    mockFetch.mockResolvedValueOnce(
      makeResponse({ status: "pending_subscriber", message: "Conferma prima" }),
    );
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);
    await fillAndSubmitForm();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Scrivici/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Scrivici/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /SCRIVICI/i })).toBeInTheDocument();
    });
  });
});

describe("EventRegistrationFlow — phone gate", () => {
  it("shows PhoneRequiredDialog on 'phone_required' response", async () => {
    mockFetch.mockResolvedValueOnce(makeResponse({ status: "phone_required" }));
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);

    await fillAndSubmitForm();

    await waitFor(() => {
      expect(screen.getByLabelText(/telefono/i)).toBeInTheDocument();
    });
  });

  it("completes the registration once the phone is supplied", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "phone_required" }))
      .mockResolvedValueOnce(
        makeResponse({
          status: "registered",
          eventTitle: "Test Night",
          eventDate: "2026-05-09T22:00:00Z",
        }),
      );
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);

    await fillAndSubmitForm();
    await waitFor(() => expect(screen.getByLabelText(/telefono/i)).toBeInTheDocument());

    await userEvent.type(screen.getByLabelText(/telefono/i), "333 123 4567");
    fireEvent.click(screen.getByRole("button", { name: /continua/i }));

    await waitFor(() => {
      const body = JSON.parse(mockFetch.mock.calls[1][1].body as string);
      expect(body.phone).toBe("+393331234567");
    });
  });

  // Legacy subscriber with neither gender nor phone on file: one pass through the form,
  // two follow-up questions, no dead end in between.
  it("walks gender -> phone -> success for a subscriber missing both", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "gender_required" }))
      .mockResolvedValueOnce(makeResponse({ status: "phone_required" }))
      .mockResolvedValueOnce(
        makeResponse({
          status: "registered",
          eventTitle: "Test Night",
          eventDate: "2026-05-09T22:00:00Z",
        }),
      );
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);

    await fillAndSubmitForm();
    await waitFor(() => expect(screen.getByRole("radio", { name: /Donna/i })).toBeInTheDocument());

    fireEvent.click(screen.getByRole("radio", { name: /Donna/i }));
    fireEvent.click(screen.getByRole("button", { name: /continua/i }));

    // The gender answer is followed by the phone dialog, not by an error.
    await waitFor(() => expect(screen.getByLabelText(/telefono/i)).toBeInTheDocument());
    expect(screen.queryByText(/Risposta non riconosciuta/i)).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/telefono/i), "333 123 4567");
    fireEvent.click(screen.getByRole("button", { name: /continua/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /CI SEI/i })).toBeInTheDocument();
    });

    expect(mockFetch).toHaveBeenCalledTimes(3);
    const genderBody = JSON.parse(mockFetch.mock.calls[1][1].body as string);
    expect(genderBody).toMatchObject({ email: "user@example.com", gender: "female" });
    const phoneBody = JSON.parse(mockFetch.mock.calls[2][1].body as string);
    expect(phoneBody).toMatchObject({ email: "user@example.com", phone: "+393331234567" });
  });
});

// Roadmap: "Il form evento riappare vuoto dopo ogni errore". A failed or
// pending follow-up step used to fall through to the empty email form, so
// everything typed in the second dialog was lost.
describe("EventRegistrationFlow — data survives errors", () => {
  it("keeps the subscribe dialog and what was typed when the call fails", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "no_subscriber" }))
      .mockResolvedValueOnce(makeResponse({ error: "Errore interno." }, false));
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);
    await fillAndSubmitForm();
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: /ISCRIVITI E ENTRA IN LISTA/i }),
      ).toBeInTheDocument(),
    );

    await userEvent.type(screen.getByLabelText(/^Nome/i), "Mario");
    await userEvent.type(screen.getByLabelText(/telefono/i), "333 123 4567");
    fireEvent.click(screen.getByRole("radio", { name: /Donna/i }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /ISCRIVITI E ENTRA IN LISTA/i }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Errore interno."));
    expect(
      screen.getByRole("heading", { name: /ISCRIVITI E ENTRA IN LISTA/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Nome/i)).toHaveValue("Mario");
    expect(screen.getByLabelText(/telefono/i)).toHaveValue("333 123 4567");
  });

  it("keeps the phone dialog and the number on error, and the retry goes through", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "phone_required" }))
      .mockResolvedValueOnce(makeResponse({ error: "Errore interno." }, false))
      .mockResolvedValueOnce(
        makeResponse({
          status: "registered",
          eventTitle: "Test Night",
          eventDate: "2026-05-09T22:00:00Z",
        }),
      );
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);
    await fillAndSubmitForm();
    await waitFor(() => expect(screen.getByLabelText(/telefono/i)).toBeInTheDocument());

    await userEvent.type(screen.getByLabelText(/telefono/i), "333 123 4567");
    fireEvent.click(screen.getByRole("button", { name: /continua/i }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Errore interno."));
    expect(screen.getByLabelText(/telefono/i)).toHaveValue("333 123 4567");

    fireEvent.click(screen.getByRole("button", { name: /continua/i }));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /CI SEI/i })).toBeInTheDocument(),
    );
    const retryBody = JSON.parse(mockFetch.mock.calls[2][1].body as string);
    expect(retryBody).toMatchObject({ email: "user@example.com", phone: "+393331234567" });
  });

  it("keeps the gender dialog on error", async () => {
    mockFetch
      .mockResolvedValueOnce(makeResponse({ status: "gender_required" }))
      .mockResolvedValueOnce(makeResponse({ error: "Errore interno." }, false));
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);
    await fillAndSubmitForm();
    await waitFor(() => expect(screen.getByRole("radio", { name: /Donna/i })).toBeInTheDocument());

    fireEvent.click(screen.getByRole("radio", { name: /Donna/i }));
    fireEvent.click(screen.getByRole("button", { name: /continua/i }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Errore interno."));
    expect(screen.getByRole("radio", { name: /Donna/i })).toBeChecked();
  });

  it("keeps the email form filled after a server error", async () => {
    mockFetch.mockResolvedValueOnce(makeResponse({ error: "Errore interno." }, false));
    render(<EventRegistrationFlow event={mockEvent} onClose={() => {}} />);
    await fillAndSubmitForm();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Errore interno."));
    expect(screen.getByLabelText(/^Email$/i)).toHaveValue("user@example.com");
    expect(screen.getByLabelText(/Conferma email/i)).toHaveValue("user@example.com");
  });
});
