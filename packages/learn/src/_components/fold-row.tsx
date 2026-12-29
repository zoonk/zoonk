"use client";

import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { ListRowTitle } from "../_components/list-group";

/** Opened rows land above the fold row, so focus moves to the first of them. */
export function focusRevealedRow(row: Element | null | undefined) {
  if (!(row instanceof HTMLElement)) {
    return;
  }

  const target = row.querySelector<HTMLElement>("a[href], button:not(:disabled)");

  if (target) {
    target.focus();
    return;
  }

  row.tabIndex = -1;
  row.focus();
}

export function FoldRow({
  controls,
  label,
  onToggle,
  open,
}: {
  controls: string;
  label: string;
  onToggle: () => void;
  open: boolean;
}) {
  return (
    <button
      aria-controls={controls}
      aria-expanded={open}
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 -mx-bleed ps-bleed flex min-h-11 w-[calc(100%+2*var(--spacing-bleed))] items-center gap-3 rounded-lg pe-1 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      onClick={onToggle}
      type="button"
    >
      <span aria-hidden="true" className="flex w-4 shrink-0 justify-center">
        <FoldChevron inline />
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5 font-medium">
        <ListRowTitle className="min-w-0">{label}</ListRowTitle>
      </span>
    </button>
  );
}
