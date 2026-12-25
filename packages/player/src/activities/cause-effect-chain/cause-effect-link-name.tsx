"use client";

import { ArrowRight } from "lucide-react";
import { useExtracted } from "next-intl";

/** "Cause → effect", the arrow pointing along the reading direction and wrapping with its effect. */
export function CauseEffectLinkName({ cause, effect }: { cause: string; effect: string }) {
  const t = useExtracted();

  return (
    <span className="flex flex-wrap items-center gap-x-1.5">
      <span>{cause}</span>
      <span className="flex min-w-0 items-center gap-x-1.5">
        <ArrowRight
          aria-label={t("led to")}
          className="text-muted-foreground size-3.5 shrink-0 rtl:-scale-x-100"
          role="img"
        />
        <span>{effect}</span>
      </span>
    </span>
  );
}
