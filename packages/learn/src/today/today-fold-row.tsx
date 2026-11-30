"use client";

import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { useExtracted } from "next-intl";
import { ListRowTitle } from "../_components/list-group";
import { DoneMark } from "../_components/status-mark";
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

export function FoldRow({
  controls,
  done,
  label,
  onToggle,
  open,
}: {
  controls: string;
  done: boolean;
  label: string;
  onToggle: () => void;
  open: boolean;
}) {
  return (
    <button
      aria-controls={controls}
      aria-expanded={open}
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 -mx-2.5 flex min-h-11 w-[calc(100%+1.25rem)] items-center gap-3 rounded-lg ps-2.5 pe-1 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      onClick={onToggle}
      type="button"
    >
      <span aria-hidden="true" className="flex w-4 shrink-0 justify-center">
        {done ? <DoneMark className="size-3.5" /> : <FoldChevron inline />}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5 font-medium">
        <ListRowTitle className="min-w-0">{label}</ListRowTitle>
        {done && <FoldChevron inline />}
      </span>
    </button>
  );
}

/** What the fold row says while it hides the rest of a day. */
export function useMoreLabel({ count, lessonsOnly }: ReturnType<typeof getFoldedRows>): string {
  const t = useExtracted();

  return lessonsOnly
    ? t("{count, plural, one {# more lesson} other {# more lessons}}", { count })
    : t("{count, plural, one {# more} other {# more}}", { count });
}
