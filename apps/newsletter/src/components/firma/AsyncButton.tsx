"use client";

/**
 * B2 — three-state button (ready → in progress → done) at a fixed width:
 * every label sits in the same grid cell, only one is visible, so the
 * text morphs in place and the layout never jumps.
 *
 * References: pixlpin.com/d/interactive-submit-button-state-animation,
 * pixlpin.com/d/text-morphing-micro-interactions.
 */
import { forwardRef } from "react";
import { FirmaIcon } from "./icons";

export type AsyncState = "idle" | "pending" | "done";

interface AsyncButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  state: AsyncState;
  labels: { idle: React.ReactNode; pending: React.ReactNode; done?: React.ReactNode };
  /** Show a check icon next to the done label (default true). */
  doneIcon?: boolean;
}

export const AsyncButton = forwardRef<HTMLButtonElement, AsyncButtonProps>(function AsyncButton(
  { state, labels, doneIcon = true, className = "", disabled, type = "button", ...rest },
  ref,
) {
  const visible: AsyncState = state === "done" && labels.done === undefined ? "idle" : state;
  const entries: Array<[AsyncState, React.ReactNode]> = [
    ["idle", labels.idle],
    ["pending", labels.pending],
  ];
  if (labels.done !== undefined) entries.push(["done", labels.done]);

  return (
    <button
      ref={ref}
      type={type}
      className={`firma-async ${className}`}
      data-state={state}
      aria-busy={state === "pending" ? true : undefined}
      disabled={disabled || state === "pending"}
      {...rest}
    >
      {entries.map(([key, label]) => (
        <span key={key} data-firma-label={key} aria-hidden={key === visible ? undefined : true}>
          {key === "pending" && <span className="firma-async__spinner" aria-hidden="true" />}
          {key === "done" && doneIcon && <FirmaIcon name="check" size={14} />}
          {label}
        </span>
      ))}
    </button>
  );
});
