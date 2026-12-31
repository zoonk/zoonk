"use client";

import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const PAGER_CLASS =
  "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 press hit-area relative inline-flex h-9 w-fit shrink-0 items-center gap-1 rounded-md px-1 text-sm font-medium whitespace-nowrap tabular-nums outline-none focus-visible:ring-[3px]";

/** "1 of 3 ›": goes to the next one and does nothing about this one. */
export function Pager({
  className,
  current,
  of,
  open,
}: {
  className?: string;
  /** From 1. */
  current: number;
  of: number;
  open: { href: string } | { onClick: () => void };
}) {
  const t = useExtracted();

  if (of < 2) {
    return null;
  }

  const shown = (
    <>
      {t({
        description: "Which one of several is on the screen, such as 1 of 3.",
        message: "{current, number} of {of, number}",
        values: { current, of },
      })}
      <span className="sr-only">
        {t({
          description: "Said by a screen reader after “1 of 3”: a press shows the next one.",
          message: ", next",
        })}
      </span>
      <ChevronRightIcon aria-hidden="true" className="size-4 rtl:rotate-180" />
    </>
  );

  return "href" in open ? (
    <LearnLink className={cn(PAGER_CLASS, className)} data-slot="pager" href={open.href}>
      {shown}
    </LearnLink>
  ) : (
    <button
      className={cn(PAGER_CLASS, className)}
      data-slot="pager"
      onClick={open.onClick}
      type="button"
    >
      {shown}
    </button>
  );
}
