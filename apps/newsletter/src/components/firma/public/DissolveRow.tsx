"use client";

/**
 * F15 — the subscription line crumbles into particles (~700 ms, once), then
 * the page's message and the way back stay. Canvas particles sampled from
 * the rendered text, colour read from --bs-cream via getComputedStyle.
 * Reduced motion, or no canvas: a plain fade. Decorative (aria-hidden): the
 * page states the outcome in real text.
 * Reference: pixlpin.com/d/particle-text-deletion.
 */
import { useEffect, useRef } from "react";
import { claimOnce, prefersReducedMotion } from "../once";

export const DISSOLVE_MS = 700;
const SAMPLE_STEP = 2;
/** Room around the text for particles to drift into (matches area-public.css). */
const PAD = 40;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 0..1, when the particle starts to leave: sweeps left to right. */
  start: number;
}

interface DissolveRowProps {
  text: string;
  /** Once-key (hash of the token, never the token). */
  onceKey: string;
  className?: string;
}

function sampleParticles(
  span: HTMLElement,
  canvas: HTMLCanvasElement,
  color: string,
): Particle[] | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const rect = span.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.ceil((rect.width + PAD * 2) * dpr);
  canvas.height = Math.ceil((rect.height + PAD * 2) * dpr);
  canvas.style.width = `${rect.width + PAD * 2}px`;
  canvas.style.height = `${rect.height + PAD * 2}px`;
  const style = getComputedStyle(span);
  ctx.scale(dpr, dpr);
  ctx.font = style.font;
  // Canvas letterSpacing exists in current Chromium/Firefox/Safari; older ones ignore it.
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing =
    style.letterSpacing;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color; // only the alpha is sampled; cleared before the first frame
  ctx.fillText(span.textContent ?? "", PAD, PAD + rect.height / 2);
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const particles: Particle[] = [];
  const step = SAMPLE_STEP * dpr;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (data[(y * width + x) * 4 + 3] > 128) {
        particles.push({
          x: x / dpr,
          y: y / dpr,
          vx: 20 + Math.random() * 60,
          vy: -(10 + Math.random() * 40),
          start: (x / width) * 0.5 + Math.random() * 0.15,
        });
      }
    }
  }
  return particles;
}

export function DissolveRow({ text, onceKey, className = "" }: DissolveRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // StrictMode runs effects twice: claim once, remember the answer.
  const claimed = useRef<boolean | null>(null);

  useEffect(() => {
    const row = rowRef.current;
    const span = textRef.current;
    const canvas = canvasRef.current;
    if (!row || !span || !canvas) return;

    if (claimed.current === null) claimed.current = claimOnce(`dissolve:${onceKey}`, "session");
    if (!claimed.current) {
      row.dataset.state = "gone";
      return;
    }

    const color =
      getComputedStyle(document.documentElement).getPropertyValue("--bs-cream").trim() ||
      "currentColor";
    const particles = prefersReducedMotion() ? null : sampleParticles(span, canvas, color);
    if (!particles) {
      row.dataset.state = "fade";
      const t = setTimeout(() => {
        row.dataset.state = "gone";
      }, DISSOLVE_MS);
      return () => clearTimeout(t);
    }

    const ctx = canvas.getContext("2d")!;
    row.dataset.state = "particles";
    const startedAt = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - startedAt) / DISSOLVE_MS);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = color;
      for (const p of particles) {
        const local = Math.max(0, (t - p.start) / (1 - p.start));
        const alpha = 1 - local;
        if (alpha <= 0) continue;
        const ease = 1 - (1 - local) ** 3;
        ctx.globalAlpha = alpha;
        ctx.fillRect(p.x + p.vx * ease, p.y + p.vy * ease, 1.5, 1.5);
      }
      ctx.globalAlpha = 1;
      if (t < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        row.dataset.state = "gone";
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [onceKey]);

  return (
    <div
      ref={rowRef}
      data-dissolve
      data-state="idle"
      className={`bs-dissolve ${className}`}
      aria-hidden="true"
    >
      <span ref={textRef} className="bs-dissolve__text">
        {text}
      </span>
      <canvas ref={canvasRef} className="bs-dissolve__canvas" />
    </div>
  );
}
