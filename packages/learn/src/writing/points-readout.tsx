"use client";

import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { useFormatScore } from "../essay/essay-labels";
import { useFormatPointsRange } from "./writing-labels";

const PERCENT = 100;

type Range = { high: number; low: number };

function renderScore(chunks: ReactNode) {
  return (
    <span className="text-readout text-foreground text-[2.5rem] leading-none tabular-nums">
      {chunks}
    </span>
  );
}

/**
 * A block's one number: the range large, its scale small beside it ("54–61 of 100"), or alone when
 * the exam gives no scale. A headline never claims more than its parts, so its ends round outward.
 */
export function PointsReadout({
  decimals,
  max,
  range,
}: {
  decimals?: number;
  max?: number;
  range: Range;
}) {
  const t = useExtracted();
  const formatRange = useFormatPointsRange();
  const formatScore = useFormatScore();
  const score = formatRange(range, { decimals, kind: "estimate" });

  if (max === undefined) {
    return renderScore(score);
  }

  return (
    <span className="text-muted-foreground flex items-baseline gap-2 text-sm font-normal">
      {t.rich({
        description:
          "A score estimate on its scale, such as “54–61 of 100”: <big> is drawn large and the rest small beside it. Put the scale where your language says it, before or after the score.",
        message: "<big>{score}</big> of {max}",
        values: { big: renderScore, max: formatScore(max), score },
      })}
    </span>
  );
}

/**
 * The range on its scale: the sure part solid, the uncertain part light, and the minimum's tick.
 * With nothing measured there is nothing to draw, so the words beside it say so.
 */
export function PointsMeter({
  max,
  minimumShare,
  range,
}: {
  max: number;
  minimumShare: number | null;
  range: Range | null;
}) {
  if (!range) {
    return null;
  }

  const low = Math.min(1, range.low / max);
  const high = Math.min(1, range.high / max);

  return (
    <div className="relative">
      <MeterParts>
        {low > 0 && <MeterPart className="bg-success" weight={low} />}
        {high > low && <MeterPart className="bg-success/40" weight={high - low} />}
        {high < 1 && <MeterPart weight={1 - high} />}
      </MeterParts>
      {minimumShare !== null && (
        <span
          aria-hidden="true"
          className="bg-foreground absolute -top-1 h-3.5 w-0.5 -translate-x-1/2 rounded-full"
          style={{ left: `${minimumShare * PERCENT}%` }}
        />
      )}
    </div>
  );
}

/** The tick's legend under a meter, marked as the tick is. */
export function MinimumLegend({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground flex items-start gap-2 text-xs">
      <span aria-hidden="true" className="bg-foreground mt-px h-3.5 w-0.5 shrink-0 rounded-full" />
      {children}
    </p>
  );
}
