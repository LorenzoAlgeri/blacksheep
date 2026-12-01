"use client";

/**
 * F7 — "CI SEI" decodes: letters spin and settle on the title, once.
 * The final text is always available to screen readers; with reduced
 * motion the final text shows immediately.
 * Reference: pixlpin.com/d/scrambly-text-animation-effect.
 */
import { useEffect, useState } from "react";
import { useReducedMotion } from "./once";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&";
const TICK_MS = 40;
/** Total ≈ 700 ms: a signature moment, played once. */
const SETTLE_PER_CHAR_MS = 55;
const START_MS = 150;

interface ScrambleTextProps {
  text: string;
  className?: string;
  as?: "span" | "h1" | "h2" | "h3" | "p";
}

function scramble(text: string, revealed: number, seed: number): string {
  return text
    .split("")
    .map((ch, i) => {
      if (i < revealed || ch === " " || ch === "'" || ch === "!") return ch;
      return GLYPHS[(seed * 7 + i * 13) % GLYPHS.length];
    })
    .join("");
}

export function ScrambleText({ text, className = "", as: Tag = "span" }: ScrambleTextProps) {
  // Same first frame on server and client (no hydration mismatch); the
  // effect below settles it, immediately when motion is reduced.
  const [shown, setShown] = useState(() => scramble(text, 0, 1));

  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const startedAt = Date.now();
    let seed = 1;
    const id = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const revealed = Math.max(0, Math.floor((elapsed - START_MS) / SETTLE_PER_CHAR_MS));
      seed += 1;
      if (revealed >= text.length) {
        setShown(text);
        clearInterval(id);
      } else {
        setShown(scramble(text, revealed, seed));
      }
    }, TICK_MS);
    return () => clearInterval(id);
  }, [text, reduced]);

  return (
    <Tag className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="firma-scramble">
        {reduced ? text : shown}
      </span>
    </Tag>
  );
}
