"use client";

import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { useExtracted } from "next-intl";
import { ListRowTitle } from "../_components/list-group";
import { DoneMark, SkippedMark } from "../_components/status-mark";
import { type getFoldedRows } from "./today-queue";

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

/**
 * `mark` stands for what the fold hides, in the mark column, and moves the chevron after the label;
 * without one the chevron takes the mark column.
 */
export function FoldRow({
  controls,
  label,
  mark,
  onToggle,
  open,
  ref,
}: {
  controls: string;
  label: string;
  mark?: "done" | "skipped";
  onToggle: () => void;
  open: boolean;
  ref?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button
      aria-controls={controls}
      aria-expanded={open}
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 -mx-bleed ps-bleed flex min-h-11 w-[calc(100%+2*var(--spacing-bleed))] items-center gap-3 rounded-lg pe-1 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      onClick={onToggle}
      ref={ref}
      type="button"
    >
      <span aria-hidden="true" className="flex w-4 shrink-0 justify-center">
        {mark === "done" && <DoneMark className="size-3.5" />}
        {mark === "skipped" && <SkippedMark />}
        {!mark && <FoldChevron inline />}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5 font-medium">
        <ListRowTitle className="min-w-0">{label}</ListRowTitle>
        {mark && <FoldChevron inline />}
      </span>
    </button>
  );
}

/** What the fold row says while it hides the rest of a day. */
export function useMoreLabel({ count, lessonsOnly }: ReturnType<typeof getFoldedRows>): string {
  const t = useExtracted();

  return lessonsOnly
    ? t({
        description:
          "[fold-row] Counts additional lessons already in today's list that are hidden until the row is expanded.",
        message: "{count, plural, one {# more lesson} other {# more lessons}}",
        values: { count },
      })
    : t("{count, plural, one {# more} other {# more}}", { count });
}
