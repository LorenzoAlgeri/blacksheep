import { describe, it, expect } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useShake } from "./useShake";

describe("useShake (B10)", () => {
  it("does not shake on mount, even with an error already there", () => {
    const { result } = renderHook(({ t }) => useShake(t), {
      initialProps: { t: "x" as string | null },
    });
    expect(result.current.shakeClass).toBe("");
  });

  it("shakes once when a new error arrives and stops on animationend", () => {
    const { result, rerender } = renderHook(({ t }) => useShake(t), {
      initialProps: { t: null as string | null },
    });
    rerender({ t: "1:Numero non valido" });
    expect(result.current.shakeClass).toBe("firma-shake");
    act(() => result.current.onAnimationEnd());
    expect(result.current.shakeClass).toBe("");
  });

  it("shakes again when the same error comes back on a new attempt", () => {
    const { result, rerender } = renderHook(({ t }) => useShake(t), {
      initialProps: { t: null as string | null },
    });
    rerender({ t: "1:Le email non coincidono" });
    act(() => result.current.onAnimationEnd());
    rerender({ t: "2:Le email non coincidono" });
    expect(result.current.shakeClass).toBe("firma-shake");
  });

  it("does not shake when the error clears", () => {
    const { result, rerender } = renderHook(({ t }) => useShake(t), {
      initialProps: { t: "1:x" as string | null },
    });
    rerender({ t: null });
    expect(result.current.shakeClass).toBe("");
  });
});
