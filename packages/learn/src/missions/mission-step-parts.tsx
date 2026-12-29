"use client";

import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { LearnLink } from "../learn-link";

export const NEXT_STEP_CLASS = "bg-brain/10 hover:bg-brain/15 font-semibold";

export function StepDoneMark() {
  return (
    <span className="bg-brain text-background flex size-6 items-center justify-center rounded-full">
      <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
    </span>
  );
}

export function StepLink({
  children,
  href,
  isNext,
}: {
  children: React.ReactNode;
  href: string;
  isNext: boolean;
}) {
  return (
    <LearnLink
      className={cn(
        "hover:bg-muted/60 focus-visible:ring-ring/50 -mx-3 flex min-h-12 items-center gap-3 rounded-xl px-3 outline-none focus-visible:ring-[3px]",
        isNext && NEXT_STEP_CLASS,
      )}
      href={href}
    >
      {children}
      <RowChevron />
    </LearnLink>
  );
}

/** Fills from its start, whichever steps are done. */
export function MissionBar({ done, total }: { done: number; total: number }) {
  return (
    <span aria-hidden="true" className="flex gap-1.5">
      {Array.from({ length: total }, (_, index) => (
        <span
          className={cn("h-2 flex-1 rounded-full", index < done ? "bg-brain" : "bg-muted")}
          key={index}
        />
      ))}
    </span>
  );
}
