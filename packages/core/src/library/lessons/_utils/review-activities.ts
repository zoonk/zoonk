import "server-only";
import { type PublishedLessonScreen } from "@zoonk/ai/tasks/lesson-spec/lesson-activity-plan";
import {
  type LessonScreen,
  type LessonSpec,
  estimateLessonMinutes,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { toReviewProblems } from "../../quality/lesson-review-problems";
import { readLessonMap } from "../lesson-map";
import { type toWritingContext } from "./lesson-writing-inputs";
import { ACTIVITY_SERVICE_TIER } from "./written-activities";

type Analytics = Parameters<typeof checkLessonQuality>[0]["analytics"];

type ReviewedStep = { content: unknown; id: string; kind: string };

/** `stepId` is the published screen a problem names, or null for the whole lesson. */
export type ActivityFinding = { problem: string; stepId: string | null };

export const ACTIVITY_REJECTION_PREFIX = "The check flagged screen ";

function toReviewScreens({
  activities,
  steps,
}: {
  activities: ReadonlyMap<number, object>;
  steps: readonly ReviewedStep[];
}): PublishedLessonScreen[] {
  return steps.map((step, index) => {
    const content = activities.get(index);
    return content ? { content, kind: "activity" } : { content: step.content, kind: step.kind };
  });
}

function readReviewSummary(summary: unknown) {
  const map = readLessonMap(summary);

  return map
    ? { ideas: map.ideas.map(({ label, text }) => ({ label, text })), shape: map.shape }
    : null;
}

/** The revised plan with only the activities that made it into the fix. */
export function keepChanges({
  original,
  revised,
  kept,
}: {
  original: LessonSpec;
  revised: LessonSpec;
  kept: ReadonlySet<number>;
}): LessonSpec {
  const screens = revised.screens.map((screen, index): LessonScreen =>
    kept.has(index) ? screen : (original.screens[index] ?? screen),
  );

  return {
    ...revised,
    estimatedMinutes: estimateLessonMinutes(screens.map((screen) => screen.kind)),
    screens,
  };
}

/**
 * The lesson check reads the lesson with its new activities. An activity it flags is left out; what
 * it finds on other screens is reported, since this fix keeps those as they are.
 */
export async function reviewActivities({
  analytics,
  context,
  steps,
  summary,
  valid,
  writerModel,
}: {
  analytics?: Analytics;
  context: ReturnType<typeof toWritingContext>;
  steps: readonly ReviewedStep[];
  summary: unknown;
  valid: ReadonlyMap<number, object>;
  writerModel: string;
}) {
  const { data, provenance } = await checkLessonQuality({
    ...context,
    analytics,
    lesson: {
      screens: toReviewScreens({ activities: valid, steps }),
      summary: readReviewSummary(summary),
    },
    serviceTier: ACTIVITY_SERVICE_TIER,
    writerModel,
  });

  const problems = toReviewProblems(data.issues);
  const onActivity = (screen: number | null) => screen !== null && valid.has(screen);
  const flagged = new Set(problems.flatMap(({ screen }) => (onActivity(screen) ? [screen] : [])));

  return {
    costUsd: provenance.costUsd,
    dropped: problems.flatMap(({ problem, screen }) =>
      onActivity(screen) && screen !== null
        ? [`${ACTIVITY_REJECTION_PREFIX}${screen + 1}: ${problem}`]
        : [],
    ),
    findings: problems.flatMap(({ problem, screen }): ActivityFinding[] =>
      onActivity(screen)
        ? []
        : [{ problem, stepId: screen === null ? null : (steps[screen]?.id ?? null) }],
    ),
    kept: new Map([...valid].filter(([index]) => !flagged.has(index))),
  };
}
