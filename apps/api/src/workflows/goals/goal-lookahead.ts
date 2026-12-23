import { type CallWait } from "@zoonk/ai/provider-options";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { type GoalPreparation } from "@zoonk/core/lookahead/goal-preparation";
import { type GoalLearner } from "@zoonk/core/lookahead/learner-lookahead";
import { sleep } from "workflow";
import { start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { retryPlanConflicts } from "../_shared/plan-conflict-retry";
import { repeatUntil } from "../_shared/repeat-until";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { requestGuestLessonStep } from "../sessions/steps/preparation-decision-step";
import { listGoalPreparationStep } from "../sessions/steps/session-preparation-steps";
import { type LessonRun, reportPlanLesson } from "./first-lesson-progress";
import {
  createGoalGenerationManifestStep,
  readGoalLearnerStep,
  readPlanOpeningTokenStep,
} from "./steps/goal-lookahead-steps";

const OUTLINE_POLL = "5s";
const MAX_OUTLINE_POLLS = 48;
const FOLLOW_POLLS = 60;

type Opening = {
  learner: GoalLearner | null;
  preparation: GoalPreparation | null;
  token: string | null;
};

/**
 * The plan's opening as the goal's learner has it now: a guest who makes an account while the plan
 * is built gets the account's lessons, not the guest's spent allowance.
 */
async function readOpening(goalId: string, previous?: Opening): Promise<Opening> {
  const [token, learner] = await Promise.all([
    readPlanOpeningTokenStep(goalId),
    readGoalLearnerStep(goalId),
  ]);

  if (previous?.token === token && previous.learner?.userId === learner?.userId) {
    return previous;
  }

  const preparation = learner
    ? await listGoalPreparationStep({ goalId, userId: learner.userId })
    : null;

  return { learner, preparation, token };
}

function waitForOpening(goalId: string): Promise<Opening> {
  return repeatUntil<Opening>({
    done: ({ preparation }) =>
      !preparation ||
      preparation.plannedLessonIds.length > 0 ||
      preparation.standInSkillIds.length === 0,
    run: (previous) => readOpening(goalId, previous),
    times: MAX_OUTLINE_POLLS,
    wait: () => sleep(OUTLINE_POLL),
  });
}

type LessonWriter = { analytics: ContentAnalytics; forExam: boolean; guestId: string | null };

function toWriter({
  context,
  inputs,
  learner,
}: {
  context: { analytics: ContentAnalytics };
  inputs: GoalCurriculumInputs;
  learner: GoalLearner;
}): LessonWriter {
  return {
    analytics: context.analytics,
    forExam: inputs.goal.kind === "exam",
    guestId: learner.isGuest ? learner.userId : null,
  };
}

/** A guest gets the one lesson they're about to start, as their session preparation does. */
async function admitForWriter(writer: LessonWriter, lessonIds: string[]): Promise<string[]> {
  const { guestId } = writer;
  const [next] = lessonIds;

  if (!guestId || !next) {
    return guestId ? [] : lessonIds;
  }

  const admitted = await requestGuestLessonStep({
    lessonId: next,
    platform: writer.analytics.platform ?? null,
    userId: guestId,
  });

  return admitted ? [next] : [];
}

async function writeLessons({
  goalId,
  lessonIds,
  wait = "soon",
  writer,
}: {
  goalId: string;
  lessonIds: string[];
  wait?: CallWait;
  writer: LessonWriter;
}): Promise<{ lessonId: string; run: LessonRun }[]> {
  const planManifest =
    lessonIds.length > 0
      ? await retryPlanConflicts(createGoalGenerationManifestStep, { goalId, lessonIds })
      : null;

  const admitted = await admitForWriter(
    writer,
    planManifest?.targets.map((target) => target.lessonId) ?? [],
  );

  const { analytics, forExam } = writer;

  return Promise.all(
    admitted.map(async (lessonId) => ({
      lessonId,
      run: await start(lessonContentWorkflow, [
        { analytics, forExam, lessonId, planGoalId: goalId, planManifest, wait },
      ]),
    })),
  );
}

export type LikelyLessons = { firstLesson: Promise<unknown>; started: string[] };

export async function startLikelyLessons({
  context,
  inputs,
  opened,
  reportedLessonId,
}: {
  context: { analytics: ContentAnalytics };
  inputs: GoalCurriculumInputs;
  opened?: Promise<unknown>;
  reportedLessonId: string | null;
}): Promise<LikelyLessons> {
  const goalId = inputs.goal.id;
  const { learner, preparation } = await waitForOpening(goalId);

  if (!learner || !preparation) {
    return { firstLesson: Promise.resolve(), started: [] };
  }

  const writer = toWriter({ context, inputs, learner });
  const [first] = preparation.plannedLessonIds;

  const opening = await writeLessons({
    goalId,
    lessonIds: first && preparation.lessonIds.includes(first) ? [first] : [],
    wait: "learner",
    writer,
  });

  const firstLesson = reportPlanLesson({ goalId, opened, reportedLessonId, writing: opening[0] });

  const [current, following] = await Promise.all([
    writeLessons({ goalId, lessonIds: preparation.lessonIds.filter((id) => id !== first), writer }),
    writeLessons({ goalId, lessonIds: preparation.laterLessonIds, wait: "later", writer }),
  ]);

  return {
    firstLesson,
    started: [...opening, ...current, ...following].map(({ lessonId }) => lessonId),
  };
}

type Followed = { opening: Opening | undefined; started: string[] };

export async function followPlanStart({
  context,
  inputs,
  started,
}: {
  context: { analytics: ContentAnalytics };
  inputs: GoalCurriculumInputs;
  started: string[];
}): Promise<void> {
  const goalId = inputs.goal.id;
  const initial: Followed = { opening: undefined, started };

  await repeatUntil<Followed>({
    // A guest's start is followed once, for placement moving it: later lessons go through the
    // guest's lesson limit as they ask for them.
    done: ({ opening, started: followed }) =>
      Boolean(opening?.learner?.isGuest) && followed.length > started.length,
    run: async (previous = initial) => {
      const opening = await readOpening(goalId, previous.opening);

      if (opening === previous.opening || !opening.learner || !opening.preparation) {
        return { opening, started: previous.started };
      }

      const { lessonIds, plannedLessonIds } = opening.preparation;
      const [first] = plannedLessonIds;

      if (!first || !lessonIds.includes(first) || previous.started.includes(first)) {
        return { opening, started: previous.started };
      }

      const written = await writeLessons({
        goalId,
        lessonIds: [first],
        wait: "learner",
        writer: toWriter({ context, inputs, learner: opening.learner }),
      });

      return {
        opening,
        started: [...previous.started, ...written.map(({ lessonId }) => lessonId)],
      };
    },
    times: FOLLOW_POLLS,
    wait: () => sleep(OUTLINE_POLL),
  });
}
