import { describe, it, expect, beforeEach } from "vitest";
import { claimOnce } from "./once";

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe("claimOnce", () => {
  it("returns true the first time and false afterwards (session scope)", () => {
    expect(claimOnce("logo-draw")).toBe(true);
    expect(claimOnce("logo-draw")).toBe(false);
  });

  it("keeps different keys apart", () => {
    expect(claimOnce("a")).toBe(true);
    expect(claimOnce("b")).toBe(true);
  });

  it("supports a persistent scope for once-per-event moments", () => {
    expect(claimOnce("confetti:abc", "local")).toBe(true);
    expect(window.localStorage.getItem("firma:once:confetti:abc")).toBe("1");
    expect(claimOnce("confetti:abc", "local")).toBe(false);
  });

  it("does not crash when storage throws", () => {
    const original = window.sessionStorage.getItem;
    window.sessionStorage.getItem = () => {
      throw new Error("blocked");
    };
    expect(() => claimOnce("x")).not.toThrow();
    window.sessionStorage.getItem = original;
  });
});
