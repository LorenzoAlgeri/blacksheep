"use client";

/**
 * F12 — "Pronti per la porta": a pill that opens into a list and ticks
 * itself: list downloaded, camera ok, offline mode ok, queue empty. Also
 * the checklist for the field test with two phones in the roadmap.
 * Reference: pixlpin.com/d/interactive-onboarding-checklist-widget.
 */
import { useId, useState } from "react";
import { FirmaIcon } from "../icons";

export interface ReadyCheck {
  key: string;
  label: string;
  done: boolean;
  hint?: string;
}

export function ReadyChecklist({ checks }: { checks: ReadyCheck[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const done = checks.filter((c) => c.done).length;
  const complete = done === checks.length;

  return (
    <div className="firma-ready" data-open={open}>
      <button
        type="button"
        className="firma-ready__pill"
        data-complete={complete}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="firma-ready__ring" aria-hidden="true">
          <svg viewBox="0 0 20 20" width="18" height="18">
            <circle cx="10" cy="10" r="8" className="firma-ready__track" />
            <circle
              cx="10"
              cy="10"
              r="8"
              className="firma-ready__progress"
              style={{ strokeDashoffset: 50.27 * (1 - done / checks.length) }}
            />
          </svg>
        </span>
        <span>
          Pronti per la porta{" "}
          <span className="firma-ready__count">
            · {done} su {checks.length}
          </span>
        </span>
      </button>
      {open && (
        <ul id={listId} className="firma-ready__list">
          {checks.map((c) => (
            <li key={c.key} data-done={c.done} className="firma-ready__item">
              <span className="firma-ready__tick" aria-hidden="true">
                {c.done ? <FirmaIcon name="check" size={14} /> : null}
              </span>
              <span>
                {c.label}
                <span className="sr-only">{c.done ? ": fatto" : ": da fare"}</span>
                {!c.done && c.hint ? <span className="firma-ready__hint">{c.hint}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
