import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, act, fireEvent } from "@testing-library/react";
import { StatusIsland } from "./StatusIsland";
import { jobStore } from "./job-store";

beforeEach(() => {
  jobStore.reset();
  document.head.innerHTML = '<link rel="icon" href="/bs-logo.svg">';
});
afterEach(cleanup);

describe("StatusIsland", () => {
  it("renders nothing without jobs", () => {
    const { container } = render(<StatusIsland />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the running job and expands on tap", () => {
    render(<StatusIsland basePath="/newsletter" />);
    act(() => {
      jobStore.start({ id: "send", label: "Invio newsletter", detail: "in corso" });
      jobStore.start({ id: "export", label: "Export XLSX" });
    });
    const summary = screen.getByRole("button", { name: /Invio newsletter · in corso/ });
    expect(summary).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(summary);
    expect(summary).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/Export XLSX/)).toBeInTheDocument();
  });

  it("drives the live favicon while a job runs", () => {
    render(<StatusIsland basePath="/newsletter" />);
    act(() => jobStore.start({ id: "send", label: "Invio" }));
    expect(document.head.querySelector("link[rel='icon']")!.getAttribute("href")).toBe(
      "/newsletter/favicons/firma/busy.svg",
    );
    act(() => jobStore.finish("send", { status: "done" }));
    expect(document.head.querySelector("link[rel='icon']")!.getAttribute("href")).toBe(
      "/bs-logo.svg",
    );
  });
});
