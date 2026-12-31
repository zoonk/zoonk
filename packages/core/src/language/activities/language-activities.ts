import { type StepKind } from "@zoonk/db";

export const LANGUAGE_ACTIVITY_TYPES = ["vocabulary", "listening", "writing", "speaking"] as const;

export type LanguageActivityType = (typeof LANGUAGE_ACTIVITY_TYPES)[number];

const ACTIVITY_STEP_KINDS: Readonly<Record<LanguageActivityType, readonly StepKind[]>> = {
  listening: ["listening"],
  speaking: ["spokenAnswer"],
  vocabulary: ["vocabulary", "translation"],
  writing: ["typedAnswer"],
};

/** Screens played outside their lesson, so what the learner turned off never comes, even alone. */
export function withoutSkippedSteps<TStep extends { kind: StepKind }>({
  activities,
  steps,
}: {
  activities: readonly LanguageActivityType[];
  steps: readonly TStep[];
}): TStep[] {
  const skipped = new Set(activities.flatMap((activity) => ACTIVITY_STEP_KINDS[activity]));
  return steps.filter((step) => !skipped.has(step.kind));
}

/** A lesson with nothing else in it keeps its screens, so it can still be played. */
export function filterSkippedSteps<TStep extends { kind: StepKind }>({
  activities,
  steps,
}: {
  activities: readonly LanguageActivityType[];
  steps: readonly TStep[];
}): TStep[] {
  const kept = withoutSkippedSteps({ activities, steps });

  return kept.some((step) => step.kind !== "summary") ? kept : [...steps];
}

export function findUnfinishedActivities({
  doneStepIds,
  steps,
}: {
  doneStepIds: ReadonlySet<string>;
  steps: readonly { id: string; kind: StepKind }[];
}): LanguageActivityType[] {
  return LANGUAGE_ACTIVITY_TYPES.filter((activity) =>
    steps.some(
      (step) => ACTIVITY_STEP_KINDS[activity].includes(step.kind) && !doneStepIds.has(step.id),
    ),
  );
}
