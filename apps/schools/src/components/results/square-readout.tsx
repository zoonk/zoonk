"use client";

import { type ResultCell } from "@zoonk/core/schools/results/see-results";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { useExtracted } from "next-intl";

/** One square's number, with what it was a term ago under it. */
export function SquareReadout({ cell: { before, share } }: { cell: ResultCell }) {
  const t = useExtracted();
  const toShare = useFormatShare();

  return (
    share !== null && (
      <span className="flex flex-col items-end">
        <span className="text-2xl font-semibold tabular-nums">{toShare(share)}</span>
        {before !== null && (
          <span className="text-muted-foreground text-sm">
            {t({
              description: "What a grade's result in a subject was the term before. A share.",
              message: "{share} last term",
              values: { share: toShare(before) },
            })}
          </span>
        )}
      </span>
    )
  );
}
