import { type Step, sql } from "@zoonk/db";
import { filterSkippedSteps } from "../../language/activities/language-activities";
import { findSittingVersion } from "../../lesson-player/_utils/lesson-rows";
import { loadProgressAnswers, loadProgressRuns } from "../../lesson-player/_utils/lesson-runs";
import { loadLessonTakes } from "../../lesson-player/_utils/lesson-takes";
import { practiceAnswers } from "../../lesson-player/_utils/practice-answers";
import { readPlaces, savedPlace } from "../../lesson-player/_utils/saved-place";
import { type LessonPlace } from "../../lesson-player/lesson-place-contract";
import { isAnswerableStep, isRetryStep } from "../../lesson-player/lesson-run";
import { stepsOfVersion } from "../../library/lessons/lesson-versions";
import { type NextContext } from "./goal-agenda";
import { type StopProgress } from "./stop-view";

type Screen = Pick<Step, "id" | "kind">;

function passedScreens({
  answered,
  place,
  steps,
}: {
  answered: Set<string>;
  place?: LessonPlace;
  steps: Screen[];
}) {
  const lastAnswer = steps.findLastIndex((step) => answered.has(step.id));

  const reached = Math.max(
    lastAnswer,
    steps.findIndex((step) => step.id === place?.stepId),
  );

  const read = steps.filter((step, index) => !isAnswerableStep(step) && index < reached);

  return new Set([
    ...read.map((step) => step.id),
    ...answered,
    ...(place?.samples ?? []),
    ...(place?.guesses.map((guess) => guess.stepId) ?? []),
  ]);
}

export async function lessonStopProgress({
  client,
  facts,
  goal,
  lessonId,
  now,
}: Pick<NextContext, "client" | "facts" | "goal" | "now"> & {
  lessonId: string;
}): Promise<StopProgress> {
  const userId = goal.userId;

  const runs = await loadProgressRuns({
    client,
    lessonId,
    organizationId: goal.organizationId,
    until: now,
    userId,
  });

  const since = runs[0]?.startedAt;

  if (!since) {
    return { answered: 0, screens: null };
  }

  const completions = practiceAnswers(runs);
  const places = readPlaces(runs);

  const version = await findSittingVersion({
    client,
    completions,
    lessonId,
    places,
    since,
    userId,
  });

  const progress = { lessonId, since, userId, version };

  const [rows, answers] = await Promise.all([
    client.query.steps.findMany({
      columns: { id: true, kind: true },
      extras: {
        isDrawn: ({ content }) => sql<boolean>`coalesce(${content}->'fields' ? 'drawn', false)`,
      },
      orderBy: { position: "asc" },
      where: { lessonId, ...stepsOfVersion(version) },
    }),
    loadProgressAnswers(progress),
  ]);

  const steps = filterSkippedSteps({ activities: facts.settings.skippedActivities, steps: rows });
  const { place } = savedPlace({ places, steps });

  const takes = steps.some((step) => step.kind === "spokenAnswer")
    ? await loadLessonTakes(progress)
    : [];

  const ids = new Set(steps.filter((step) => isAnswerableStep(step)).map((step) => step.id));

  const completed = new Set(completions.map((item) => item.stepId));

  const answered = new Set(
    [
      ...completed,
      ...answers.map((answer) => answer.stepId),
      ...takes.map((take) => take.questionId),
    ].filter((id) => ids.has(id)),
  );

  const passed = passedScreens({ answered, place, steps });

  const retries = steps.filter((step) => {
    // A drawn board is put right as it's answered, so it's never asked again.
    if (completed.has(step.id) || step.isDrawn || !isRetryStep(step)) {
      return false;
    }

    const attempts = answers.filter((answer) => answer.stepId === step.id);
    return attempts.length === 1 && !attempts[0]?.isCorrect;
  });

  return { answered: passed.size, screens: steps.length + retries.length };
}
