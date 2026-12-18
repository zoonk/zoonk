import { type Step } from "@zoonk/db";
import { filterSkippedSteps } from "../../language/activities/language-activities";
import { loadProgressAnswers, loadProgressRuns } from "../../lesson-player/_utils/lesson-runs";
import { loadLessonTakes } from "../../lesson-player/_utils/lesson-takes";
import { readPlaces, savedPlace } from "../../lesson-player/_utils/saved-place";
import { type LessonPlace } from "../../lesson-player/lesson-place-contract";
import { isAnswerableStep, isRetryStep } from "../../lesson-player/lesson-run";
import { countChallengeDecisions } from "../../library/challenges/challenge-graph";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { safeParseStepContent } from "../../library/steps/contract/step-contract";
import { withLearnerVersionRows } from "../../library/variants/learner-versions";
import { type NextContext } from "./goal-agenda";
import { type StopProgress } from "./stop-view";

type Screen = Pick<Step, "content" | "id" | "kind">;

async function challengeShare({
  answered,
  client,
  lessonId,
  place,
  userId,
}: Pick<NextContext, "client"> & {
  answered: Set<string>;
  lessonId: string;
  place?: LessonPlace;
  userId: string;
}) {
  const path = place?.challenges.find((mark) => mark.stepId === place.stepId);

  if (!path?.choiceIds.length || answered.has(path.stepId)) {
    return 0;
  }

  const rows = await client.step.findMany({
    select: { content: true, id: true, itemId: true, kind: true },
    where: { id: path.stepId },
  });

  const [row] = await withLearnerVersionRows({ client, lessonId, rows, userId });
  const challenge = safeParseStepContent("challenge", row?.content).data;

  if (!challenge) {
    return 0;
  }

  return path.choiceIds.length / countChallengeDecisions(challenge, path.choiceIds);
}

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

  const [rows, runs] = await Promise.all([
    client.step.findMany({
      orderBy: { position: "asc" },
      select: { content: true, id: true, kind: true },
      where: { lessonId, ...CURRENT_STEPS },
    }),
    loadProgressRuns({ client, lessonId, until: now, userId }),
  ]);

  const since = runs[0]?.startedAt;

  if (!since) {
    return { answered: 0, screens: null };
  }

  const steps = filterSkippedSteps({ activities: facts.settings.skippedActivities, steps: rows });
  const { place } = savedPlace({ places: readPlaces(runs), steps });
  const progress = { lessonId, since, userId };

  const [answers, takes] = await Promise.all([
    loadProgressAnswers(progress),
    steps.some((step) => step.kind === "spokenAnswer") ? loadLessonTakes(progress) : [],
  ]);

  const ids = new Set(steps.filter((step) => isAnswerableStep(step)).map((step) => step.id));

  const answered = new Set(
    [...answers.map((answer) => answer.stepId), ...takes.map((take) => take.questionId)].filter(
      (id) => ids.has(id),
    ),
  );

  const passed = passedScreens({ answered, place, steps });
  const partial = await challengeShare({ answered, client, lessonId, place, userId });

  const retries = steps.filter((step) => {
    if (!isRetryStep(step)) {
      return false;
    }

    const attempts = answers.filter((answer) => answer.stepId === step.id);
    return attempts.length === 1 && !attempts[0]?.isCorrect;
  });

  return { answered: passed.size + partial, screens: steps.length + retries.length };
}
