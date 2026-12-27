"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** In a list's place when it didn't load, with the way to load it again. */
export function ListLoadError({ className, onRetry }: { className?: string; onRetry: () => void }) {
  const t = useExtracted();

  return (
    <span
      className={cn("text-muted-foreground flex flex-wrap items-center gap-x-1 text-sm", className)}
      role="alert"
    >
      {t("Couldn’t load the list.")}
      <Button onClick={onRetry} type="button" variant="link">
        {t("Try again")}
      </Button>
    </span>
  );
}
