"use client";

/**
 * F8 — the welcome party on /confirm: a short rain (≤ 1.2 s) of little brand
 * sheep stickers (G2) in the brand colours, once per confirmation. Decorative
 * only: aria-hidden, pointer-events none, nothing with reduced motion.
 *
 * DOM pieces animated by one CSS keyframe with per-piece variables; colours
 * come from the --bs-* variables in CSS.
 * Reference: pixlpin.com/d/country-selection-confetti-animation.
 */
import { useEffect, useRef, useState } from "react";
import { claimOnce, prefersReducedMotion } from "../once";

/** Longest piece: delay + fall. Kept ≤ 1.2 s (a signature moment, once). */
export const SHEEP_RAIN_TOTAL_MS = 1200;
const MAX_DELAY_MS = 250;
const MIN_FALL_MS = 650;

const TONES = ["cream", "gold", "burgundy", "black"] as const;

interface Piece {
  id: number;
  x: number;
  drift: number;
  spin: number;
  delay: number;
  fall: number;
  scale: number;
  tone: (typeof TONES)[number];
}

function makePieces(count: number): Piece[] {
  return Array.from({ length: count }, (_, id) => {
    const delay = Math.round(Math.random() * MAX_DELAY_MS);
    return {
      id,
      x: Math.round(Math.random() * 100),
      drift: Math.round((Math.random() - 0.5) * 24),
      spin: Math.round((Math.random() - 0.5) * 540),
      delay,
      fall: Math.round(
        MIN_FALL_MS + Math.random() * (SHEEP_RAIN_TOTAL_MS - MAX_DELAY_MS - MIN_FALL_MS),
      ),
      scale: 0.7 + Math.random() * 0.6,
      tone: TONES[id % TONES.length],
    };
  });
}

interface SheepRainProps {
  /** Once-key for this confirmation (hash of the token, never the token). */
  onceKey: string;
  /** Wait before starting, e.g. until the title has landed. */
  delayMs?: number;
  count?: number;
}

export function SheepRain({ onceKey, delayMs = 0, count = 22 }: SheepRainProps) {
  const [pieces, setPieces] = useState<Piece[] | null>(null);
  // StrictMode runs effects twice: claim once, remember the answer.
  const claimed = useRef<boolean | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    if (claimed.current === null) claimed.current = claimOnce(`sheep-rain:${onceKey}`, "local");
    if (!claimed.current) return;
    const start = setTimeout(() => setPieces(makePieces(count)), delayMs);
    return () => clearTimeout(start);
  }, [onceKey, delayMs, count]);

  useEffect(() => {
    if (!pieces) return;
    const done = setTimeout(() => setPieces(null), SHEEP_RAIN_TOTAL_MS + 50);
    return () => clearTimeout(done);
  }, [pieces]);

  if (!pieces) return null;

  return (
    <div data-sheep-rain className="bs-sheep-rain" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          data-sheep
          className={`bs-sheep-rain__piece bs-sheep-rain__piece--${p.tone}`}
          style={
            {
              "--x": `${p.x}vw`,
              "--drift": `${p.drift}vw`,
              "--spin": `${p.spin}deg`,
              "--delay": `${p.delay}ms`,
              "--fall": `${p.fall}ms`,
              "--scale": p.scale,
            } as React.CSSProperties
          }
        >
          <svg viewBox="0 0 36 28" width="28" height="22">
            {/* die-cut border, then the little sheep */}
            <path
              className="bs-sheep-rain__cut"
              d="M8 20c-3 0-5-3-3-5-2-3 1-6 3-5 1-3 5-4 7-2 2-3 6-2 7 1 3-1 6 2 5 5 2 1 2 6-2 6z"
            />
            <circle className="bs-sheep-rain__cut" cx="30" cy="16" r="4.5" />
            <path
              className="bs-sheep-rain__wool"
              d="M8 20c-3 0-5-3-3-5-2-3 1-6 3-5 1-3 5-4 7-2 2-3 6-2 7 1 3-1 6 2 5 5 2 1 2 6-2 6z"
            />
            <circle className="bs-sheep-rain__face" cx="30" cy="16" r="3.5" />
          </svg>
        </span>
      ))}
    </div>
  );
}
