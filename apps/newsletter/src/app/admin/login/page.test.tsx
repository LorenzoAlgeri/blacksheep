import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

const { signInMock } = vi.hoisted(() => ({ signInMock: vi.fn() }));
vi.mock("next-auth/react", () => ({ signIn: signInMock }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

import AdminLoginPage from "./page";

afterEach(() => {
  cleanup();
  signInMock.mockReset();
});

function fill() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@b.it" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "x" } });
}

describe("AdminLoginPage — firma (B2, B10)", () => {
  it("shows the pending state on the same button while signing in", async () => {
    signInMock.mockImplementation(() => new Promise(() => {}));
    render(<AdminLoginPage />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "ACCEDI" }));
    expect(await screen.findByRole("button", { name: "ACCESSO..." })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });

  it("announces wrong credentials and shakes the form once", async () => {
    signInMock.mockResolvedValue({ error: "CredentialsSignin" });
    const { container } = render(<AdminLoginPage />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "ACCEDI" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Credenziali non valide.");
    expect(container.querySelector("form")).toHaveClass("firma-shake");
  });
});

describe("AdminLoginPage — firma (F1)", () => {
  it("shows the brand logo as an accessible image", () => {
    render(<AdminLoginPage />);
    expect(screen.getByRole("img", { name: "BLACK SHEEP" })).toBeInTheDocument();
  });
});
