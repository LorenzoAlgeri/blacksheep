"use client";

/**
 * B4 — action bar that appears with the number of selected rows.
 * References: pixlpin.com/d/data-table-hover-preview-and-selection-interaction,
 * pixlpin.com/d/hierarchical-bulk-checkbox-hover-preview-interaction.
 */
import { RollingNumber } from "../RollingNumber";

interface SelectionBarProps {
  count: number;
  onSend: () => void;
  onClear: () => void;
  sending?: boolean;
  disabled?: boolean;
}

export function SelectionBar({
  count,
  onSend,
  onClear,
  sending = false,
  disabled = false,
}: SelectionBarProps) {
  if (count <= 0) return null;
  return (
    <div role="toolbar" aria-label="Azioni sulla selezione" className="firma-selection-bar">
      <span className="firma-selection-bar__count">
        <RollingNumber value={count} /> <span>{count === 1 ? "selezionato" : "selezionati"}</span>
      </span>
      <div className="firma-selection-bar__actions">
        <button
          type="button"
          onClick={onSend}
          disabled={sending || disabled}
          className="firma-selection-bar__primary"
        >
          {sending ? "Invio in corso..." : `Invia ai selezionati (${count})`}
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={sending}
          className="firma-selection-bar__secondary"
        >
          Deseleziona
        </button>
      </div>
    </div>
  );
}
