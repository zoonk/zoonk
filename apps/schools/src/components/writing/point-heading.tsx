"use client";

import { ArrowUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** One thing texts are read for, and how many do it better than in their text before. */
export function PointHeading({
  as: Name = "h2",
  up,
  ...name
}: { as?: "h2" | "h3"; up: number } & { children: React.ReactNode }) {
  const t = useExtracted();

  return (
    <div className="flex items-center justify-between gap-4">
      <Name className="text-base">{name.children}</Name>
      {up > 0 && (
        <span className="flex shrink-0 items-center gap-1 font-mono text-sm tabular-nums">
          <ArrowUpIcon aria-hidden="true" className="text-success size-4" />
          <span aria-hidden="true">{up}</span>
          <span className="sr-only">
            {t({
              description:
                "Beside one thing a class's text was read for: how many students do it better than in their text before.",
              message: "{count, plural, one {# moved up} other {# moved up}}",
              values: { count: up },
            })}
          </span>
        </span>
      )}
    </div>
  );
}
