import { describe, it, expect, beforeEach } from "vitest";
import { applyFavicon } from "./live-favicon";

beforeEach(() => {
  document.head.innerHTML = '<link rel="icon" href="/newsletter/bs-logo.svg" type="image/svg+xml">';
});

describe("applyFavicon", () => {
  it("swaps the icon href to the busy frame while busy and restores it after", () => {
    const restore = applyFavicon(true, "/newsletter");
    const link = document.head.querySelector<HTMLLinkElement>("link[rel='icon']")!;
    expect(link.getAttribute("href")).toBe("/newsletter/favicons/firma/busy.svg");
    restore();
    expect(link.getAttribute("href")).toBe("/newsletter/bs-logo.svg");
  });

  it("does nothing when not busy", () => {
    const restore = applyFavicon(false, "/newsletter");
    expect(document.head.querySelector("link[rel='icon']")!.getAttribute("href")).toBe(
      "/newsletter/bs-logo.svg",
    );
    restore();
  });

  it("creates an icon link if none exists", () => {
    document.head.innerHTML = "";
    const restore = applyFavicon(true, "");
    expect(document.head.querySelector("link[rel='icon']")!.getAttribute("href")).toBe(
      "/favicons/firma/busy.svg",
    );
    restore();
    expect(document.head.querySelector("link[data-firma-favicon]")).toBeNull();
  });
});
