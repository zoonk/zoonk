"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** The textarea names it in `aria-describedby`, so a screen reader reads the count on focus, not on every word. */
export function EssayWordCount({
  className,
  id,
  words,
}: {
  className?: string;
  id: string;
  words: number;
}) {
  const t = useExtracted();

  return (
    <p
      className={cn("text-muted-foreground min-h-4 font-mono text-xs tabular-nums", className)}
      id={id}
    >
      {words > 0 && t("{count, plural, one {# word} other {# words}}", { count: words })}
    </p>
  );
}
