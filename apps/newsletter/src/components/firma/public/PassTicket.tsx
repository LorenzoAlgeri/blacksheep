"use client";

/**
 * F6 — the pass as a ticket: card with a perforated edge that tilts under
 * the finger or cursor (max 6°, back flat when released), with a gold sheen.
 * F17 — on first opening, a veil with the night's details dissolves and
 * leaves the QR; the QR is drawn from the first frame underneath, so it is
 * readable before the effect ends. G2 — brand stickers on the card.
 *
 * The QR never tilts while the page is still (resting state is flat) and the
 * sheen never covers it. Reduced motion: no tilt, no veil.
 *
 * References: pixlpin.com/d/holographic-ticket,
 * pixlpin.com/d/interactive-travel-ticket-cards-with-halftone-shaders,
 * pixlpin.com/d/thanos-snap-ticket.
 */
import { useEffect, useMemo, useRef } from "react";
import { claimOnce, prefersReducedMotion } from "../once";
import { qrModulesPath } from "./pass-qr";
import { shortHash } from "./hash";
import { Sticker } from "./Sticker";

const MAX_TILT_DEG = 6;
const QUIET_ZONE = 2;

interface PassTicketProps {
  /** What the QR encodes: `${siteUrl}/pass/<token>`, same as the PDF. */
  qrValue: string;
  /** Big day number on the veil ("15"). Decorative. */
  day?: string;
  /** Short month on the veil ("MAG"). Decorative. */
  month?: string;
  className?: string;
}

const round = (n: number, digits: number) => Number(n.toFixed(digits)) || 0;

function setTilt(el: HTMLElement, rx: number, ry: number, mx: number, my: number) {
  el.style.setProperty("--bs-tilt-x", `${round(rx, 2)}deg`);
  el.style.setProperty("--bs-tilt-y", `${round(ry, 2)}deg`);
  el.style.setProperty("--bs-sheen-x", `${round(mx * 100, 1)}%`);
  el.style.setProperty("--bs-sheen-y", `${round(my * 100, 1)}%`);
}

export function PassTicket({ qrValue, day, month, className = "" }: PassTicketProps) {
  const ticketRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  // StrictMode runs effects twice: claim once, remember the answer.
  const veilClaim = useRef<boolean | null>(null);
  const { size, d } = useMemo(() => qrModulesPath(qrValue), [qrValue]);
  const box = size + QUIET_ZONE * 2;

  useEffect(() => {
    const veil = veilRef.current;
    if (!veil) return;
    if (veilClaim.current === null) {
      veilClaim.current = claimOnce(`pass-veil:${shortHash(qrValue)}`, "session");
    }
    // Already seen in this session: the QR shows straight away.
    if (!veilClaim.current) veil.dataset.skip = "true";
  }, [qrValue]);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = ticketRef.current;
    if (!el || prefersReducedMotion()) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    // Pointer at the right edge tips the right side away (rotateY), top edge tips back (rotateX).
    setTilt(el, (0.5 - py) * 2 * MAX_TILT_DEG, (px - 0.5) * 2 * MAX_TILT_DEG, px, py);
    el.dataset.tilting = "true";
  }

  function handlePointerEnd() {
    const el = ticketRef.current;
    if (!el || prefersReducedMotion()) return;
    setTilt(el, 0, 0, 0.5, 0.5);
    delete el.dataset.tilting;
  }

  return (
    <div className={`bs-ticket-stage ${className}`}>
      <div
        ref={ticketRef}
        data-pass-ticket
        className="bs-ticket"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerEnd}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        <span className="bs-ticket__sheen" aria-hidden="true" />

        <div className="bs-ticket__head">
          <Sticker name="sheep" size={44} className="bs-ticket__sticker-sheep" />
          <span className="bs-ticket__brand" aria-hidden="true">
            BLACK SHEEP
          </span>
          <Sticker name="every-monday" size={92} className="bs-ticket__sticker-monday" />
        </div>

        <div className="bs-ticket__qr-wrap">
          <svg
            role="img"
            aria-label="QR del pass"
            viewBox={`0 0 ${box} ${box}`}
            className="bs-ticket__qr"
            shapeRendering="crispEdges"
          >
            <rect width={box} height={box} className="bs-ticket__qr-light" />
            <path
              d={d}
              transform={`translate(${QUIET_ZONE} ${QUIET_ZONE})`}
              className="bs-ticket__qr-dark"
            />
          </svg>

          {/* F17: decorative veil with the night's details; CSS dissolves it
              once (works without JS), JS only skips it on a second viewing. */}
          <div ref={veilRef} data-pass-veil className="bs-ticket__veil" aria-hidden="true">
            {day ? <span className="bs-ticket__veil-day">{day}</span> : null}
            {month ? <span className="bs-ticket__veil-month">{month}</span> : null}
          </div>
        </div>

        <div className="bs-ticket__perf" aria-hidden="true" />

        <div className="bs-ticket__stub">
          <Sticker name="in-list" size={84} className="bs-ticket__sticker-list" />
        </div>
      </div>
    </div>
  );
}
