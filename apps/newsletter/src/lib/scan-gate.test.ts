import { describe, expect, it } from "vitest";
import { createScanGate } from "./scan-gate";

describe("createScanGate", () => {
  it("accepts the first sighting and holds the same key while it stays in view", () => {
    const gate = createScanGate(1500);
    expect(gate.accept("qr-a", 0)).toBe(true);
    expect(gate.accept("qr-a", 16)).toBe(false);
    expect(gate.accept("qr-a", 1400)).toBe(false); // each sighting extends the hold
    expect(gate.accept("qr-a", 2800)).toBe(false);
  });

  it("lets the same key through again once it has been out of view for the release gap", () => {
    const gate = createScanGate(1500);
    expect(gate.accept("qr-a", 0)).toBe(true);
    expect(gate.accept("qr-a", 1500)).toBe(true);
  });

  it("never delays a different key", () => {
    const gate = createScanGate(1500);
    expect(gate.accept("qr-a", 0)).toBe(true);
    expect(gate.accept("qr-b", 10)).toBe(true);
  });

  it("forgets the held key on release, so the next sighting counts as a new one", () => {
    const gate = createScanGate(1500);
    expect(gate.accept("qr-a", 0)).toBe(true);
    expect(gate.accept("qr-a", 16)).toBe(false);

    gate.release();

    expect(gate.accept("qr-a", 32)).toBe(true);
    expect(gate.accept("qr-a", 48)).toBe(false); // and it is held again from there
  });
});
