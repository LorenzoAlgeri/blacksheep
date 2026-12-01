"use client";

/**
 * B13 — filter as a chip: a button opens a small menu of options, the
 * active filter stays visible as a chip and the X removes it.
 * References: pixlpin.com/d/deployments-table-filter-interaction,
 * pixlpin.com/d/status-labels-popover-menu.
 */
import { useEffect, useId, useRef, useState } from "react";
import { FirmaIcon } from "../icons";

interface FilterOption {
  value: string;
  label: string;
}

interface FilterMenuProps {
  /** Name of the filtered field, e.g. "Stato". */
  label: string;
  options: FilterOption[];
  /** "" means no filter. */
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function FilterMenu({ label, options, value, onChange, className = "" }: FilterMenuProps) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const active = options.find((o) => o.value === value) ?? null;

  useEffect(() => {
    if (!open) return;
    const first =
      menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]') ??
      menuRef.current?.querySelector<HTMLElement>('[role="menuitemradio"]');
    first?.focus();
    const onPointer = (e: MouseEvent) => {
      if (
        !menuRef.current?.contains(e.target as Node) &&
        !buttonRef.current?.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [open]);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  function onMenuKey(e: React.KeyboardEvent) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [],
    );
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(index + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div className={`firma-filter ${className}`}>
      <div className="relative">
        <button
          ref={buttonRef}
          type="button"
          className="firma-filter__button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={() => setOpen((v) => !v)}
        >
          <FirmaIcon name="filter" size={14} aria-hidden="true" />
          Filtra per {label.toLowerCase()}
        </button>
        {open && (
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={`Filtra per ${label.toLowerCase()}`}
            className="firma-menu"
            onKeyDown={onMenuKey}
          >
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="menuitemradio"
                aria-checked={option.value === value}
                tabIndex={-1}
                className="firma-menu__item"
                onClick={() => {
                  onChange(option.value);
                  close();
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {active && (
        <span className="firma-chip">
          <span>
            {label}: {active.label}
          </span>
          <button
            type="button"
            className="firma-chip__remove"
            aria-label={`Togli filtro ${label}: ${active.label}`}
            onClick={() => onChange("")}
          >
            <FirmaIcon name="close" size={12} aria-hidden="true" />
          </button>
        </span>
      )}
    </div>
  );
}
