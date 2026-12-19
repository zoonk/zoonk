"use client";

import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** The one frame of the field a learner asks in, wherever it shows: 44px, the container radius. */
export const TUTOR_COMPOSER_FRAME_CLASS = "bg-card ring-input rounded-xl ring-1 ring-inset";

/** Where a page's composer sits: at the foot of its column, over what scrolls under it. */
export const TUTOR_COMPOSER_POSITION_CLASS =
  "mt-auto z-10 -mx-(--page-gutter) bg-background px-(--page-gutter) pt-2 pb-3 lg:pb-6";

export const TUTOR_SUGGESTION_CLASS =
  "bg-background h-auto min-h-11 max-w-full py-1.5 text-left wrap-anywhere whitespace-normal";

export function TutorCompactPrompt({ className }: { className: string }) {
  const t = useExtracted("feedback");

  return (
    <span aria-hidden="true" className={cn("text-muted-foreground text-sm", className)}>
      {t({ description: "[feedback-topic] A question the learner can send.", message: "Question" })}
    </span>
  );
}

/** A page's composer at its place, with the line its key hint takes under it where there's a keyboard. */
export function TutorComposerSkeleton() {
  const t = useExtracted();

  return (
    <div className={TUTOR_COMPOSER_POSITION_CLASS}>
      <div
        className={cn(
          TUTOR_COMPOSER_FRAME_CLASS,
          "@container/composer flex min-h-11 items-center gap-2 pr-2 pl-3",
        )}
      >
        <span className="text-muted-foreground min-w-0 flex-1 truncate text-base md:text-sm @max-[14rem]/composer:hidden">
          {t("Ask anything")}
        </span>
        <TutorCompactPrompt className="hidden flex-1 @max-[14rem]/composer:block" />
        <Skeleton className="size-7.5 shrink-0 rounded-md" />
      </div>
      <div className="mt-2 hidden h-5 items-center pointer-fine:flex">
        <Skeleton className="h-3 w-40" />
      </div>
    </div>
  );
}
