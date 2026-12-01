"use client";

/**
 * F4 — numbers that roll when they change. Never counts up from zero on
 * mount: the first value is shown as is, only later changes animate,
 * and only the digits that changed move.
 *
 * References: pixlpin.com/d/numberflow-animated-number-component,
 * pixlpin.com/d/slot-text-animation-library.
 */
import { useState } from "react";

// "always": Italian CLDR skips the separator on 4-digit numbers (2670);
// the team writes "2.670".
const formatter = new Intl.NumberFormat("it-IT", { useGrouping: "always" });

interface RollingNumberProps {
  value: number;
  className?: string;
}

interface RollState {
  value: number;
  direction: "idle" | "up" | "down";
  oldText: string;
  generation: number;
}

export function RollingNumber({ value, className = "" }: RollingNumberProps) {
  const [roll, setRoll] = useState<RollState>(() => ({
    value,
    direction: "idle",
    oldText: formatter.format(value),
    generation: 0,
  }));

  // "Storing information from previous renders" pattern: adjust state
  // during render when the prop changes (no effect, no extra paint).
  if (roll.value !== value) {
    setRoll({
      value,
      direction: value > roll.value ? "up" : "down",
      oldText: formatter.format(roll.value),
      generation: roll.generation + 1,
    });
  }

  const text = formatter.format(value);
  const chars = text.split("");
  const offset = chars.length - roll.oldText.length;

  return (
    <span className={`firma-roll ${className}`} data-rolling={roll.direction}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" style={{ display: "inline-flex" }}>
        {chars.map((ch, i) => {
          const changed = roll.direction !== "idle" && roll.oldText[i - offset] !== ch;
          return (
            <span
              key={`${chars.length - i}-${changed ? roll.generation : 0}`}
              className="firma-roll__digit"
              data-digit
              data-changed={changed}
            >
              <span className="firma-roll__track">{ch}</span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
