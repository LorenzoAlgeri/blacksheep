/**
 * G2 — brand stickers with a white die-cut border: the black sheep,
 * «EVERY MONDAY», «SEI IN LISTA». Inline SVG, colours from --bs-* only,
 * decorative (aria-hidden): the same words always exist as real text nearby.
 *
 * References: pixlpin.com/d/custom-icon-badges,
 * pixlpin.com/d/vega-brand-evolution-animated-stickers.
 */
export type StickerName = "sheep" | "every-monday" | "in-list";

interface StickerProps {
  name: StickerName;
  /** Width in px; the height follows the sticker's own proportions. */
  size?: number;
  className?: string;
}

const CUT = {
  stroke: "var(--bs-cream)",
  strokeWidth: 6,
  strokeLinejoin: "round" as const,
  strokeLinecap: "round" as const,
};

const SHEEP_BODY =
  "M15 38c-6 0-9-6-5-10-4-5 1-11 6-9 1-6 10-8 13-3 4-5 12-4 14 2 6-2 12 4 9 9 5 3 3 11-3 11z";

const VIEWBOX: Record<StickerName, [number, number]> = {
  sheep: [72, 56],
  "every-monday": [124, 40],
  "in-list": [104, 40],
};

export function Sticker({ name, size, className = "" }: StickerProps) {
  const [w, h] = VIEWBOX[name];
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={size ?? w}
      height={size ? (size * h) / w : h}
      aria-hidden="true"
      focusable="false"
      className={`bs-sticker bs-sticker--${name} ${className}`}
    >
      {name === "sheep" && (
        <>
          {/* die-cut border: the whole silhouette, stroked wide in cream */}
          <g data-sticker-cut style={{ fill: "var(--bs-cream)" }} {...CUT}>
            <path d={SHEEP_BODY} />
            <ellipse cx="57" cy="31" rx="9" ry="10" />
            <path d="M22 40v8M30 40v8M40 40v8M48 40v8" />
          </g>
          <g style={{ fill: "var(--bs-black)", stroke: "var(--bs-black)" }} strokeLinecap="round">
            <path d={SHEEP_BODY} />
            <ellipse cx="57" cy="31" rx="7" ry="8" />
            <path d="M22 40v6M30 40v6M40 40v6M48 40v6" strokeWidth="3" fill="none" />
          </g>
          <circle cx="59" cy="29" r="1.4" style={{ fill: "var(--bs-cream)" }} />
          <path
            d="M51 24l-4-3"
            style={{ stroke: "var(--bs-black)" }}
            strokeWidth="3"
            strokeLinecap="round"
          />
        </>
      )}

      {name === "every-monday" && (
        <>
          <rect
            data-sticker-cut
            x="5"
            y="5"
            width="114"
            height="30"
            rx="15"
            style={{ fill: "var(--bs-cream)" }}
            {...CUT}
          />
          <rect
            x="5"
            y="5"
            width="114"
            height="30"
            rx="15"
            style={{ fill: "var(--bs-burgundy)" }}
          />
          <text
            x="62"
            y="24.5"
            textAnchor="middle"
            style={{
              fill: "var(--bs-cream)",
              fontFamily: "var(--font-brand)",
              fontSize: 11,
              letterSpacing: "0.12em",
            }}
          >
            EVERY MONDAY
          </text>
        </>
      )}

      {name === "in-list" && (
        <>
          <rect
            data-sticker-cut
            x="5"
            y="5"
            width="94"
            height="30"
            rx="6"
            style={{ fill: "var(--bs-cream)" }}
            {...CUT}
          />
          <rect x="5" y="5" width="94" height="30" rx="6" style={{ fill: "var(--bs-gold)" }} />
          <text
            x="52"
            y="24.5"
            textAnchor="middle"
            style={{
              fill: "var(--bs-navy)",
              fontFamily: "var(--font-brand)",
              fontSize: 11,
              letterSpacing: "0.1em",
            }}
          >
            SEI IN LISTA
          </text>
        </>
      )}
    </svg>
  );
}
