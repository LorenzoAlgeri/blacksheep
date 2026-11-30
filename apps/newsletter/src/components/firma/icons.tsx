/**
 * G1 — one keyline icon set for outcomes and states (scanner, badges,
 * toasts, empty states). 24px grid, 1.75 stroke, round caps, currentColor:
 * colour always comes from the surrounding text colour (CSS variables).
 *
 * Reference: pixlpin.com/d/minimal-dark-status-and-progress-icon-set,
 * pixlpin.com/d/keyline-icon-set-grid-reveal (logic, not style).
 */
import type { SVGProps } from "react";

export type FirmaIconName =
  | "check"
  | "check-double"
  | "clock"
  | "cross"
  | "ban"
  | "send"
  | "calendar"
  | "archive"
  | "draft"
  | "alert"
  | "info"
  | "cloud-sync"
  | "cloud-off"
  | "queue"
  | "ticket"
  | "door"
  | "camera"
  | "list"
  | "bell"
  | "search"
  | "filter"
  | "undo"
  | "close"
  | "sheep";

const PATHS: Record<FirmaIconName, React.ReactNode> = {
  check: <path d="M5 12.5l4.2 4.2L19 7" />,
  "check-double": (
    <>
      <path d="M2.5 12.5l4 4L15 8" />
      <path d="M11 16.5l1 0L21.5 7" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  cross: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9 9l6 6M15 9l-6 6" />
    </>
  ),
  ban: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M6 6l12 12" />
    </>
  ),
  send: <path d="M4 12l16-7-6 16-3-6.5L4 12zM11 14.5L20 5" />,
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  archive: (
    <>
      <rect x="3.5" y="4.5" width="17" height="4" rx="1" />
      <path d="M5 8.5v10a1 1 0 001 1h12a1 1 0 001-1v-10M10 12.5h4" />
    </>
  ),
  draft: <path d="M14.5 5.5l4 4L9 19H5v-4l9.5-9.5zM12.5 7.5l4 4" />,
  alert: (
    <>
      <path d="M12 4l9 16H3l9-16z" />
      <path d="M12 10v4.5M12 17.2v.3" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5M12 7.8v.3" />
    </>
  ),
  "cloud-sync": (
    <>
      <path d="M7 18a4.5 4.5 0 01-.5-9 6 6 0 0111.5 1.5A3.75 3.75 0 0117.5 18H7z" />
      <path d="M9.5 13.5l2 2 3.5-3.5" />
    </>
  ),
  "cloud-off": (
    <>
      <path d="M7 18a4.5 4.5 0 01-.5-9 6 6 0 0111.5 1.5A3.75 3.75 0 0117.5 18H7z" />
      <path d="M4 4l16 16" />
    </>
  ),
  queue: <path d="M5 7h14M5 12h14M5 17h8" />,
  ticket: (
    <>
      <path d="M4 7.5A1.5 1.5 0 015.5 6h13A1.5 1.5 0 0120 7.5V10a2 2 0 000 4v2.5a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 16.5V14a2 2 0 000-4V7.5z" />
      <path d="M14 6.5v2M14 11v2M14 15.5v2" />
    </>
  ),
  door: (
    <>
      <path d="M6 20V4.5h9.5V20M4 20h16" />
      <path d="M12.5 12.5v.5" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8.5A1.5 1.5 0 015.5 7H8l1.5-2h5L16 7h2.5A1.5 1.5 0 0120 8.5v9a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 17.5v-9z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  list: <path d="M9 7h11M9 12h11M9 17h11M4.5 7h.5M4.5 12h.5M4.5 17h.5" />,
  bell: (
    <>
      <path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15L6 16.5z" />
      <path d="M10 20.5a2 2 0 004 0" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4 4" />
    </>
  ),
  filter: <path d="M4 6h16M7 12h10M10 18h4" />,
  undo: <path d="M9 7L5 11l4 4M5 11h9.5a4.5 4.5 0 010 9H11" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  sheep: (
    <>
      <path d="M7.5 9.5a3 3 0 015-2 3 3 0 015 2 3 3 0 01.5 5.5 3 3 0 01-5 2.5 3 3 0 01-5-2.5 3 3 0 01-.5-5.5z" />
      <path d="M10.5 12.5h.01M14 12.5h.01M11 17.5v3M14 17.5v3" />
    </>
  ),
};

interface FirmaIconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: FirmaIconName;
  size?: number;
}

export function FirmaIcon({ name, size = 16, className, ...rest }: FirmaIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      data-icon={name}
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}
