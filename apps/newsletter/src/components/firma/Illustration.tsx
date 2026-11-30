"use client";

/**
 * G3 — line illustrations: cream keyline on navy, one accent (burgundy),
 * a grain overlay that echoes the hero noise. G4 — the sleeping sheep that
 * wakes up when touched (only in empty states and the 404, never as a
 * persistent mascot: that was discarded in Track B v2).
 *
 * References: pixlpin.com/d/linedash-illustration-style,
 * pixlpin.com/d/interactive-sleeping-mascot-micro-interaction.
 */
import { useState } from "react";

export type IllustrationName =
  | "sleeping-sheep"
  | "empty-list"
  | "lost"
  | "envelope-gone"
  | "calendar";

interface IllustrationProps {
  name: IllustrationName;
  size?: number;
  className?: string;
}

const STROKE = {
  stroke: "var(--bs-cream)",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  fill: "none",
};

function Grain({ id }: { id: string }) {
  return (
    <defs>
      <filter id={id} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
        <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 0.95  0 0 0 0.10 0" />
        <feComposite in2="SourceGraphic" operator="in" />
      </filter>
    </defs>
  );
}

function SleepingSheep() {
  const [awake, setAwake] = useState(false);
  return (
    <button
      type="button"
      className="firma-sheep"
      data-awake={awake}
      onClick={() => setAwake((v) => !v)}
      aria-label={awake ? "La pecora è sveglia" : "Sveglia la pecora"}
      aria-pressed={awake}
    >
      <svg viewBox="0 0 160 110" width="100%" height="100%" aria-hidden="true">
        <Grain id="firma-grain-sheep" />
        <g {...STROKE}>
          {/* ground */}
          <path d="M14 96h132" opacity="0.35" />
          {/* wool body */}
          <path
            className="firma-sheep__body"
            d="M42 88c-10 0-14-10-8-16-6-8 2-18 10-14 2-10 16-12 20-4 6-8 20-6 22 4 10-4 20 6 14 14 8 4 6 16-4 16z"
          />
          {/* head */}
          <g className="firma-sheep__head">
            <path d="M104 74c0-9 6-15 14-15s13 6 13 14-6 13-14 13-13-4-13-12z" />
            {/* eyes: closed lines asleep, dots awake */}
            <path className="firma-sheep__eye-closed" d="M112 72q3 2 6 0M122 72q3 2 6 0" />
            <path className="firma-sheep__eye-open" d="M115 71v1M125 71v1" strokeWidth="2.4" />
            <path d="M106 64l-6-4M129 63l6-4" />
          </g>
          {/* legs */}
          <path d="M52 88v6M64 88v6M80 88v6M92 88v6" />
        </g>
        {/* the z's (burgundy accent) */}
        <g
          className="firma-sheep__z"
          stroke="var(--bs-burgundy)"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
        >
          <path d="M128 40h8l-8 8h8" />
          <path d="M140 24h6l-6 6h6" />
        </g>
        <rect width="160" height="110" filter="url(#firma-grain-sheep)" />
      </svg>
    </button>
  );
}

export function Illustration({ name, size = 160, className }: IllustrationProps) {
  if (name === "sleeping-sheep") {
    return (
      <div className={className} style={{ width: size }} data-illustration={name}>
        <SleepingSheep />
      </div>
    );
  }

  const gid = `firma-grain-${name}`;
  return (
    <div className={className} style={{ width: size }} data-illustration={name} aria-hidden="true">
      <svg viewBox="0 0 160 110" width="100%" height="100%" className="firma-illu">
        <Grain id={gid} />
        <g {...STROKE}>
          {name === "empty-list" && (
            <>
              <rect x="38" y="18" width="84" height="76" rx="6" />
              <path d="M52 38h40M52 52h56M52 66h30" opacity="0.5" />
              <path
                className="firma-illu__accent"
                stroke="var(--bs-burgundy)"
                d="M100 74l8 8 16-18"
              />
            </>
          )}
          {name === "lost" && (
            <>
              <path d="M20 92c20-6 40 6 60 0s40-8 60 0" opacity="0.35" />
              <path d="M70 30c0-12 20-12 20 0 0 10-10 10-10 22" />
              <path
                className="firma-illu__accent"
                stroke="var(--bs-burgundy)"
                d="M80 66v1"
                strokeWidth="3"
              />
              <circle cx="80" cy="44" r="30" opacity="0.25" />
            </>
          )}
          {name === "envelope-gone" && (
            <>
              <rect x="40" y="34" width="80" height="52" rx="4" />
              <path d="M40 38l40 28 40-28" />
              <path
                className="firma-illu__accent"
                stroke="var(--bs-burgundy)"
                d="M126 24l10-10M130 34h12M120 18v-10"
              />
            </>
          )}
          {name === "calendar" && (
            <>
              <rect x="44" y="26" width="72" height="64" rx="6" />
              <path d="M44 42h72M60 18v14M100 18v14" />
              <path
                className="firma-illu__accent"
                stroke="var(--bs-burgundy)"
                d="M70 62l8 8 14-16"
              />
            </>
          )}
        </g>
        <rect width="160" height="110" filter={`url(#${gid})`} />
      </svg>
    </div>
  );
}
