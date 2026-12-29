"use client";

import { type PathLinkOutline } from "@zoonk/core/plans/plan-link-contract";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { StagesPreview } from "../stages/stages-preview";

/** A shared plan as All stages draws the learner's own. Nobody has walked it yet. */
export function SharedPlanPath({ stages }: { stages: PathLinkOutline["stages"] }) {
  return (
    <StagesPreview
      stages={stages.map(({ lessons, topics }) => ({
        closer: null,
        lessonsTotal: lessons,
        subject: null,
        title: [...new Set(topics.map(({ name }) => name))].join(FACT_SEPARATOR),
      }))}
    />
  );
}
