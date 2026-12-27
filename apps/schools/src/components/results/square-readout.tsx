"use client";

import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { useExtracted } from "next-intl";
import { useChangeText } from "./use-change-text";

function Readout({ share, under }: { share: number; under: string }) {
  const toShare = useFormatShare();

  return (
    <span className="flex flex-col items-end">
      <span className="text-2xl font-semibold tabular-nums">{toShare(share)}</span>
      {under && <span className="text-muted-foreground text-sm tabular-nums">{under}</span>}
    </span>
  );
}

/** One square's number, with what it was a term ago under it. */
export function SquareReadout({
  cell: { before, share },
}: {
  cell: { before: number | null; share: number | null };
}) {
  const t = useExtracted();
  const toShare = useFormatShare();

  const under =
    before === null
      ? ""
      : t({
          description: "What a grade's result in a subject was the term before. A share.",
          message: "{share} before",
          values: { share: toShare(before) },
        });

  return share !== null && <Readout share={share} under={under} />;
}

/**
 * A town's, with what moved if anything did. What it was isn't said: a change comes from the questions two tests
 * both asked, and the number from all of them.
 */
export function TownReadout({ change, share }: { change: number | null; share: number | null }) {
  const toChange = useChangeText();
  return share !== null && <Readout share={share} under={change === 0 ? "" : toChange(change)} />;
}
