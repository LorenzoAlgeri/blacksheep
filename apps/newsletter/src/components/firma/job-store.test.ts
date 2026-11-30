import { describe, it, expect, beforeEach } from "vitest";
import { jobStore } from "./job-store";

beforeEach(() => jobStore.reset());

describe("jobStore", () => {
  it("starts empty", () => {
    expect(jobStore.getSnapshot()).toEqual([]);
  });

  it("adds, updates and finishes a job", () => {
    jobStore.start({ id: "send", label: "Invio newsletter" });
    expect(jobStore.getSnapshot()).toHaveLength(1);
    expect(jobStore.getSnapshot()[0]).toMatchObject({ id: "send", status: "running" });

    jobStore.update("send", { detail: "1.200 / 2.670" });
    expect(jobStore.getSnapshot()[0].detail).toBe("1.200 / 2.670");

    jobStore.finish("send", { status: "done", detail: "Inviata" });
    expect(jobStore.getSnapshot()[0]).toMatchObject({ status: "done", detail: "Inviata" });
  });

  it("starting the same id twice replaces it instead of duplicating", () => {
    jobStore.start({ id: "queue", label: "Coda" });
    jobStore.start({ id: "queue", label: "Coda", detail: "3 in coda" });
    expect(jobStore.getSnapshot()).toHaveLength(1);
    expect(jobStore.getSnapshot()[0].detail).toBe("3 in coda");
  });

  it("isBusy is true only while a job runs", () => {
    expect(jobStore.isBusy()).toBe(false);
    jobStore.start({ id: "x", label: "Export" });
    expect(jobStore.isBusy()).toBe(true);
    jobStore.finish("x", { status: "error" });
    expect(jobStore.isBusy()).toBe(false);
  });

  it("remove drops the job and notifies subscribers", () => {
    let calls = 0;
    const unsubscribe = jobStore.subscribe(() => calls++);
    jobStore.start({ id: "a", label: "A" });
    jobStore.remove("a");
    unsubscribe();
    expect(jobStore.getSnapshot()).toEqual([]);
    expect(calls).toBe(2);
  });

  it("returns a stable snapshot between changes", () => {
    jobStore.start({ id: "a", label: "A" });
    expect(jobStore.getSnapshot()).toBe(jobStore.getSnapshot());
  });
});
