"use client";

import { useExtracted } from "next-intl";
import { useFormatShare } from "../_utils/percent";

const PERCENT = 100;

export function CoverProgress({ share }: { share: number }) {
  const t = useExtracted();
  const formatShare = useFormatShare();

  return (
    <span
      aria-label={t({
        description:
          "Read aloud for a thin bar: how much of a lesson the learner has already done.",
        message: "Lesson progress",
      })}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(share * PERCENT)}
      aria-valuetext={formatShare(share)}
      className="bg-foreground/12 absolute inset-x-0 bottom-0 h-1 forced-color-adjust-none"
      data-slot="cover-progress"
      role="progressbar"
    >
      <span className="bg-success block h-full" style={{ width: `${share * PERCENT}%` }} />
    </span>
  );
}
