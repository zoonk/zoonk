"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { ArrowRight } from "lucide-react";
import { useExtracted } from "next-intl";

/** "Cause → effect", the arrow pointing along the reading direction and wrapping with its effect. */
export function CauseEffectLinkName({
  cause,
  className,
  effect,
}: {
  cause: string;
  className?: string;
  effect: string;
}) {
  const t = useExtracted();

  return (
    <span className={cn("flex flex-wrap items-center gap-x-1.5", className)}>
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
