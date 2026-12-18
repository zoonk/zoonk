import { type Step } from "@zoonk/db";
import { filterSkippedSteps } from "../../language/activities/language-activities";
import { loadProgressAnswers, loadProgressRuns } from "../../lesson-player/_utils/lesson-runs";
import { loadLessonTakes } from "../../lesson-player/_utils/lesson-takes";
import { readPlaces, savedPlace } from "../../lesson-player/_utils/saved-place";
import { type LessonPlace } from "../../lesson-player/lesson-place-contract";
import { isAnswerableStep, isRetryStep } from "../../lesson-player/lesson-run";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { listCasePaths } from "../../library/simulations/chapter-case-validate";
import { isCaseContent } from "../../library/steps/contract/simulation-content";
import { safeParseStepContent } from "../../library/steps/contract/step-contract";
import { type NextContext } from "./goal-agenda";
import { type StopProgress } from "./stop-view";

type Screen = Pick<Step, "content" | "id" | "kind">;

async function caseShare({
  client,
  place,
  answered,
}: Pick<NextContext, "client"> & { place?: LessonPlace; answered: Set<string> }) {
  const path = place?.cases.find((mark) => mark.stepId === place.stepId);

  if (!path?.choices.length || answered.has(path.stepId)) {
    return 0;
  }

  const row = await client.step.findUnique({
    select: { content: true },
    where: { id: path.stepId },
  });

  const content = safeParseStepContent("simulation", row?.content).data;

  if (!content || !isCaseContent(content)) {
    return 0;
  }

  const paths = (listCasePaths(content.case).paths ?? []).filter(({ choices }) =>
    path.choices.every((choice, index) => choices[index]?.move === choice.move),
  );

  const longest = Math.max(...paths.map(({ choices }) => choices.length));
  return longest > 0 ? path.choices.length / longest : 0;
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
  const partial = await caseShare({ answered, client, place });

  const retries = steps.filter((step) => {
    if (!isRetryStep(step)) {
      return false;
    }

    const attempts = answers.filter((answer) => answer.stepId === step.id);
    return attempts.length === 1 && !attempts[0]?.isCorrect;
  });

  return { answered: passed.size + partial, screens: steps.length + retries.length };
}
