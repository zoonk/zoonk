"use client";

import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import { expectedInteraction } from "../_utils/activity-expected";
import { type ActivityCheckedProps } from "../activity-renderer";
import { TracerPredictionLog } from "./tracer-parts";
import { predictionResults } from "./tracer-predictions";

/** Every prediction with what the run gave, for one the learner checked before stepping past it. */
export function CodeTracerExplain({ answer, content }: ActivityCheckedProps<"codeTracer">) {
  const results = predictionResults({
    expected: expectedInteraction(getActivityExpected(content), "assignment")?.pairs ?? null,
    fields: content.fields,
    predictions: answer?.kind === "assignment" ? answer.pairs : {},
  });

  return <TracerPredictionLog results={results} />;
}
