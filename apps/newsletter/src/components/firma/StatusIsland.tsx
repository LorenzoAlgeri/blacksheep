"use client";

/**
 * F9 — status island for long jobs: a pill at the top that stays while you
 * work elsewhere and expands on tap. Reads the shared job store, the same
 * one the live favicon (F10) reads.
 * References: pixlpin.com/d/dynamic-island-live-activities-ui-motion,
 * pixlpin.com/d/agentic-status-toast-stack.
 */
import { useEffect, useState } from "react";
import { jobStore, useJobs } from "./job-store";
import { useLiveFavicon } from "./live-favicon";

/** Finished jobs stay visible this long, then leave. */
const LINGER_MS = 4000;

export function StatusIsland({ basePath = "" }: { basePath?: string }) {
  const jobs = useJobs();
  const [open, setOpen] = useState(false);
  useLiveFavicon(basePath);

  useEffect(() => {
    const finished = jobs.filter((j) => j.status !== "running");
    if (finished.length === 0) return;
    const timers = finished.map((j) => setTimeout(() => jobStore.remove(j.id), LINGER_MS));
    return () => timers.forEach(clearTimeout);
  }, [jobs]);

  if (jobs.length === 0) return null;

  const running = jobs.filter((j) => j.status === "running");
  const lead = running[0] ?? jobs[jobs.length - 1];
  const status = running.length > 0 ? "running" : lead.status;

  return (
    <div
      className="firma-island"
      data-status={status}
      data-open={open}
      role="status"
      aria-live="polite"
    >
      <button
        type="button"
        className="firma-island__summary"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="firma-island__dot" aria-hidden="true" />
        <span className="flex-1">
          {lead.label}
          {lead.detail ? ` · ${lead.detail}` : ""}
        </span>
        {jobs.length > 1 && <span className="text-xs opacity-60">+{jobs.length - 1}</span>}
      </button>
      {open && (
        <ul className="firma-island__list">
          {jobs.map((j) => (
            <li key={j.id}>
              {j.label}
              {j.detail ? ` — ${j.detail}` : ""}
              {j.status === "done" ? " · fatto" : j.status === "error" ? " · errore" : ""}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
