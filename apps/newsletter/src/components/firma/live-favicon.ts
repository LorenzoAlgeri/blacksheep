/**
 * F10 — live favicon only while work is running (newsletter send,
 * offline scanner queue). Still the rest of the time.
 * Reference: pixlpin.com/d/animated-browser-tab-favicon-micro-interaction.
 *
 * The busy frame is a static SVG with its own SMIL rotation: browsers that
 * animate SVG favicons show it moving, the others show a still badge.
 */
import { useEffect } from "react";
import { useJobs } from "./job-store";

export function applyFavicon(busy: boolean, basePath: string): () => void {
  if (!busy || typeof document === "undefined") return () => {};
  let link = document.head.querySelector<HTMLLinkElement>("link[rel='icon']");
  let created = false;
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    link.setAttribute("data-firma-favicon", "");
    document.head.appendChild(link);
    created = true;
  }
  const original = link.getAttribute("href");
  const originalType = link.getAttribute("type");
  link.setAttribute("href", `${basePath}/favicons/firma/busy.svg`);
  link.setAttribute("type", "image/svg+xml");
  const target = link;
  return () => {
    if (created) {
      target.remove();
      return;
    }
    if (original !== null) target.setAttribute("href", original);
    if (originalType !== null) target.setAttribute("type", originalType);
    else target.removeAttribute("type");
  };
}

export function useLiveFavicon(basePath: string) {
  const jobs = useJobs();
  const busy = jobs.some((j) => j.status === "running");
  useEffect(() => applyFavicon(busy, basePath), [busy, basePath]);
}
