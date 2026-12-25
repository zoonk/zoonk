import "server-only";
import { activityContentSchema } from "../../activities/activity-templates";
import { readPractices } from "../../quality/practice-read";
import { type LessonActivitiesDraftState } from "../add-lesson-activities";
import { addCost, readLessonInputs } from "./lesson-activity-stages";
import { ACTIVITY_SERVICE_TIER, checkWrittenActivities } from "./written-activities";

function toPractices(checked: Awaited<ReturnType<typeof checkWrittenActivities>>) {
  return checked.flatMap(({ converted, index, problems }) => {
    const parsed =
      converted.ok && problems.length === 0
        ? activityContentSchema.safeParse(converted.content)
        : null;

    return parsed?.success ? [{ content: parsed.data, screen: index }] : [];
  });
}

/**
 * Runs each written activity through core's validator and its programs. On the first try a cheap
 * model also reads the ones that pass, one screen at a time, so what's unclear is written again.
 */
export async function checkStage(
  state: Extract<LessonActivitiesDraftState, { stage: "check" }>,
  analytics?: Parameters<typeof readPractices>[0]["analytics"],
): Promise<LessonActivitiesDraftState> {
  const { inputs } = await readLessonInputs(state.lessonId);

  const checked = await checkWrittenActivities({
    indexes: state.indexes,
    language: inputs.language,
    tables: inputs.data,
    written: state.written,
  });

  const { firstTry, written: _written, indexes: _indexes, model: _model, ...rest } = state;

  const read = await readPractices({
    analytics,
    language: inputs.language,
    practices: firstTry ? [] : toPractices(checked),
    serviceTier: ACTIVITY_SERVICE_TIER,
  });

  const costUsd = addCost(state.costUsd, read.costUsd);

  const activities = checked.map((activity) => ({
    ...activity,
    model: state.model,
    problems: [
      ...activity.problems,
      ...read.problems
        .filter(({ screen }) => screen === activity.index)
        .map(({ problem }) => problem),
    ],
  }));

  if (!firstTry) {
    return activities.some(({ problems }) => problems.length > 0)
      ? { ...rest, costUsd, firstTry: activities, stage: "write" }
      : { ...rest, activities, costUsd, stage: "review" };
  }

  return {
    ...rest,
    activities: firstTry.map(
      (activity) => activities.find(({ index }) => index === activity.index) ?? activity,
    ),
    stage: "review",
  };
}
