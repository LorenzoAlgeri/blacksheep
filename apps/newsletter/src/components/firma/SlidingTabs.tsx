"use client";

/**
 * B3 — an indicator that slides between tabs. One component for the admin
 * navigation (links) and the subscriber status tabs (buttons).
 * References: pixlpin.com/d/shared-layout-animation-tab-navigation,
 * pixlpin.com/d/moving-nav-pill.
 */
import Link from "next/link";
import { motion, MotionConfig } from "motion/react";
import { RollingNumber } from "./RollingNumber";

export interface SlidingTabItem {
  key: string;
  label: string;
  count?: number;
  href?: string;
}

interface SlidingTabsProps {
  /** Unique per page: scopes the shared layout animation. */
  id: string;
  label: string;
  items: SlidingTabItem[];
  active: string;
  onChange?: (key: string) => void;
  variant?: "tabs" | "nav";
  className?: string;
  /** For variant="tabs": id of the element the tabs control. */
  controls?: string;
}

const SPRING = { type: "tween", duration: 0.2, ease: [0.16, 1, 0.3, 1] } as const;

function Indicator({ id }: { id: string }) {
  return (
    <motion.span
      layoutId={`firma-tab-${id}`}
      className="firma-tab__indicator"
      data-tab-indicator
      transition={SPRING}
    />
  );
}

export function SlidingTabs({
  id,
  label,
  items,
  active,
  onChange,
  variant = "tabs",
  className = "",
  controls,
}: SlidingTabsProps) {
  if (variant === "nav") {
    return (
      <MotionConfig reducedMotion="user">
        <nav aria-label={label} className={`firma-tabs ${className}`}>
          {items.map((item) => {
            const isActive = item.key === active;
            return (
              <Link
                key={item.key}
                href={item.href ?? item.key}
                className="firma-tab"
                aria-current={isActive ? "page" : undefined}
                onClick={() => onChange?.(item.key)}
              >
                {isActive && <Indicator id={id} />}
                {item.label}
              </Link>
            );
          })}
        </nav>
      </MotionConfig>
    );
  }

  const move = (from: number, delta: number) => {
    const next = items[(from + delta + items.length) % items.length];
    onChange?.(next.key);
    if (typeof document !== "undefined") {
      requestAnimationFrame(() => document.getElementById(`${id}-tab-${next.key}`)?.focus());
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div role="tablist" aria-label={label} className={`firma-tabs ${className}`}>
        {items.map((item, index) => {
          const isActive = item.key === active;
          return (
            <button
              key={item.key}
              id={`${id}-tab-${item.key}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={controls}
              tabIndex={isActive ? 0 : -1}
              className="firma-tab"
              onClick={() => onChange?.(item.key)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  e.preventDefault();
                  move(index, 1);
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  move(index, -1);
                }
              }}
            >
              {isActive && <Indicator id={id} />}
              {item.label}
              {typeof item.count === "number" && (
                <span className="firma-tab__count">
                  <RollingNumber value={item.count} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </MotionConfig>
  );
}
