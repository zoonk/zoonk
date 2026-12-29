"use client";

import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowDownIcon, ArrowUpIcon, CircleMinusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export type MovedChaptersEffect = NonNullable<NonNullable<PathChangeView["effect"]>["chapters"]>;

type Move = keyof MovedChaptersEffect;

const MARKS = { next: ArrowUpIcon, out: CircleMinusIcon, waiting: ArrowDownIcon };

/** A level brought back whole moves twenty chapters; the first few say which way it goes. */
const CHAPTERS_NAMED = 3;

function useMoveLabel() {
  const t = useExtracted();

  return (move: Move): string => {
    const labels = {
      next: t({
        description: "Screen reader label of a chapter a plan change puts first",
        message: "Comes next",
      }),
      out: t({
        description: "Screen reader label of a chapter a plan change takes out",
        message: "Leaves your plan",
      }),
      waiting: t({
        description: "Screen reader label of a chapter a plan change puts after others",
        message: "Comes later",
      }),
    };

    return labels[move];
  };
}

function MovedRows({ move, titles }: { move: Move; titles: readonly string[] }) {
  const t = useExtracted();
  const label = useMoveLabel()(move);
  const Mark = MARKS[move];
  const more = titles.length - CHAPTERS_NAMED;

  return (
    <>
      {titles.slice(0, CHAPTERS_NAMED).map((title) => (
        <li
          className={cn("flex gap-3 py-2", move !== "next" && "text-muted-foreground")}
          key={title}
        >
          <Mark aria-label={label} className="mt-0.5 size-4 shrink-0" role="img" />
          <span className={cn("min-w-0 flex-1 wrap-break-word", move === "next" && "font-medium")}>
            {title}
          </span>
        </li>
      ))}
      {more > 0 && (
        <li className="text-muted-foreground flex gap-3 py-2">
          <span aria-hidden="true" className="size-4 shrink-0" />
          {t("{count, plural, one {# more chapter} other {# more chapters}}", { count: more })}
        </li>
      )}
    </>
  );
}

/** The chapters a change moves, in the order they'll come: what's next, what waits, what leaves. */
export function MovedChapters({ chapters }: { chapters: MovedChaptersEffect }) {
  return (
    <ul className="divide-y text-sm">
      <MovedRows move="next" titles={chapters.next} />
      <MovedRows move="waiting" titles={chapters.waiting} />
      <MovedRows move="out" titles={chapters.out} />
    </ul>
  );
}
