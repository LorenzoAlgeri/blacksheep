"use client";

/**
 * B16 — search pill that widens on focus and says how many rows match.
 * Esc clears. Reference: pixlpin.com/d/highlight-search.
 */
import { useId, useState } from "react";
import { FirmaIcon } from "../icons";

interface SearchPillProps {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  resultCount: number;
  className?: string;
}

export function SearchPill({
  label,
  placeholder,
  value,
  onChange,
  resultCount,
  className = "",
}: SearchPillProps) {
  const [focused, setFocused] = useState(false);
  const countId = useId();
  const hasQuery = value.trim().length > 0;
  const expanded = focused || hasQuery;

  return (
    <div
      className={`firma-search ${className}`}
      data-search-pill
      data-expanded={expanded ? "true" : "false"}
    >
      <FirmaIcon name="search" size={14} className="firma-search__icon" aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        aria-describedby={hasQuery ? countId : undefined}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.preventDefault();
            onChange("");
          }
        }}
        className="firma-search__input"
      />
      <span id={countId} className="firma-search__count" aria-live="polite">
        {hasQuery ? `${resultCount} ${resultCount === 1 ? "risultato" : "risultati"}` : ""}
      </span>
    </div>
  );
}
