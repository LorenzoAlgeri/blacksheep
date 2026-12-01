"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { signOut } from "next-auth/react";
import { SlidingTabs } from "@/components/firma/SlidingTabs";

const NAV_ITEMS = [
  { href: "/admin", label: "Iscritti" },
  { href: "/admin/events", label: "Eventi" },
  { href: "/admin/compose", label: "Invia" },
  { href: "/admin/settings", label: "Impostazioni" },
] as const;

/** Longest matching prefix wins, so Eventi stays lit on /admin/events/[id]. */
function activeHref(pathname: string | null): string {
  if (!pathname) return "";
  const match = [...NAV_ITEMS]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  return match?.href ?? "";
}

export function AdminNav() {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const active = activeHref(pathname);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const closeMenu = (returnFocus: boolean) => {
    setIsOpen(false);
    if (returnFocus) toggleRef.current?.focus();
  };

  return (
    <>
      {/* Desktop nav: B3, the indicator slides between sections */}
      <div className="firma-admin-nav hidden sm:flex items-center gap-4 font-body text-xs text-bs-cream/40">
        <SlidingTabs
          id="admin-nav"
          label="Sezioni admin"
          variant="nav"
          items={NAV_ITEMS.map((item) => ({ key: item.href, label: item.label, href: item.href }))}
          active={active}
        />
        <span className="text-bs-cream/10" aria-hidden="true">
          |
        </span>
        <a
          href="/newsletter"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-bs-cream transition-colors"
        >
          Vedi sito ↗
        </a>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/newsletter/admin/login" })}
          className="hover:text-bs-cream transition-colors"
          aria-label="Esci dall'area amministratore"
        >
          Esci
        </button>
      </div>

      {/* Mobile hamburger button */}
      <button
        ref={toggleRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="sm:hidden p-2 text-bs-cream/50 hover:text-bs-cream transition-colors"
        aria-label={isOpen ? "Chiudi menu" : "Apri menu"}
        aria-expanded={isOpen}
        aria-controls="admin-mobile-menu"
      >
        {isOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {/* Mobile dropdown: opens with a short 200 ms drop */}
      {isOpen && (
        <nav
          id="admin-mobile-menu"
          aria-label="Menu admin"
          className="firma-admin-menu sm:hidden absolute top-full left-0 right-0 bg-black/95 backdrop-blur-sm border-t border-bs-cream/10 py-2 z-50"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              closeMenu(true);
            }
          }}
        >
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => closeMenu(false)}
              aria-current={active === item.href ? "page" : undefined}
              className={`block px-4 py-3 text-sm font-body transition-colors ${
                active === item.href ? "text-bs-cream" : "text-bs-cream/50 hover:text-bs-cream"
              }`}
            >
              {item.label}
            </Link>
          ))}
          <div className="mx-4 my-1 h-px bg-bs-cream/10" />
          <a
            href="/newsletter"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => closeMenu(false)}
            className="block px-4 py-3 text-sm font-body text-bs-cream/50 hover:text-bs-cream transition-colors"
          >
            Vedi sito ↗
          </a>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/newsletter/admin/login" })}
            className="block w-full text-left px-4 py-3 text-sm font-body text-bs-cream/50 hover:text-bs-cream transition-colors"
            aria-label="Esci dall'area amministratore"
          >
            Esci
          </button>
        </nav>
      )}
    </>
  );
}
