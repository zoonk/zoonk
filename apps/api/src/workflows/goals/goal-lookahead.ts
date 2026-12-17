import { type CallWait } from "@zoonk/ai/provider-options";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { type GoalPreparation } from "@zoonk/core/lookahead/goal-preparation";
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
  readPlanOpeningTokenStep,
} from "./steps/goal-lookahead-steps";

const OUTLINE_POLL = "5s";
const MAX_OUTLINE_POLLS = 48;
const FOLLOW_POLLS = 60;

type Followed = { openingToken: string | null | undefined; started: string[] };

async function waitForOpening(input: { goalId: string; userId: string }) {
  const { preparation } = await repeatUntil<{ preparation: GoalPreparation; token: string | null }>(
    {
      done: ({ preparation: ready }) =>
        ready.plannedLessonIds.length > 0 || ready.standInSkillIds.length === 0,
      run: async (previous) => {
        const token = await readPlanOpeningTokenStep(input.goalId);

        return previous?.token === token
          ? previous
          : { preparation: await listGoalPreparationStep(input), token };
      },
      times: MAX_OUTLINE_POLLS,
      wait: () => sleep(OUTLINE_POLL),
    },
  );

  return preparation;
}

type LessonWriter = {
  analytics: ContentAnalytics;
  forExam: boolean;
  /** A guest's lesson goes through their one new lesson, as their session preparation's does. */
  guestId: string | null;
};

function toWriter({
  context,
  inputs,
}: {
  context: { analytics: ContentAnalytics };
  inputs: GoalCurriculumInputs;
}): LessonWriter {
  return {
    analytics: context.analytics,
    forExam: inputs.goal.kind === "exam",
    guestId: inputs.isGuest ? inputs.goal.userId : null,
  };
}

async function admitForWriter(writer: LessonWriter, lessonIds: string[]): Promise<string[]> {
  const { guestId } = writer;

  if (!guestId) {
    return lessonIds;
  }

  const requests = await Promise.all(
    lessonIds.map((lessonId) =>
      requestGuestLessonStep({
        lessonId,
        platform: writer.analytics.platform ?? null,
        userId: guestId,
      }),
    ),
  );

  return lessonIds.filter((_, index) => requests[index]);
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
  reportedLessonId,
}: {
  context: { analytics: ContentAnalytics };
  inputs: GoalCurriculumInputs;
  reportedLessonId: string | null;
}): Promise<LikelyLessons> {
  const { id: goalId, userId } = inputs.goal;
  const writer = toWriter({ context, inputs });
  const preparation = await waitForOpening({ goalId, userId });
  const [first] = preparation.plannedLessonIds;

  const opening = await writeLessons({
    goalId,
    lessonIds: first && preparation.lessonIds.includes(first) ? [first] : [],
    wait: "learner",
    writer,
  });

  const firstLesson = reportPlanLesson({ goalId, reportedLessonId, writing: opening[0] });

  const [current, following] = await Promise.all([
    writeLessons({ goalId, lessonIds: preparation.lessonIds.filter((id) => id !== first), writer }),
    writeLessons({ goalId, lessonIds: preparation.laterLessonIds, wait: "later", writer }),
  ]);

  return {
    firstLesson,
    started: [...opening, ...current, ...following].map(({ lessonId }) => lessonId),
  };
}

export async function followPlanStart({
  context,
  inputs,
  started,
}: {
  context: { analytics: ContentAnalytics };
  inputs: GoalCurriculumInputs;
  started: string[];
}): Promise<void> {
  const writer = toWriter({ context, inputs });

  const initial: Followed = { openingToken: undefined, started };

  await repeatUntil<Followed>({
    // A guest's start is followed once, for placement moving it: later lessons go through the
    // guest's lesson limit as they ask for them.
    done: (followed) => inputs.isGuest && followed.started.length > started.length,
    run: async (previous = initial) => {
      const openingToken = await readPlanOpeningTokenStep(inputs.goal.id);

      if (openingToken === previous.openingToken) {
        return previous;
      }

      const { lessonIds, plannedLessonIds } = await listGoalPreparationStep({
        goalId: inputs.goal.id,
        userId: inputs.goal.userId,
      });

      const [first] = plannedLessonIds;

      if (!first || !lessonIds.includes(first) || previous.started.includes(first)) {
        return { openingToken, started: previous.started };
      }

      const written = await writeLessons({
        goalId: inputs.goal.id,
        lessonIds: [first],
        wait: "learner",
        writer,
      });

      return {
        openingToken,
        started: [...previous.started, ...written.map(({ lessonId }) => lessonId)],
      };
    },
    times: FOLLOW_POLLS,
    wait: () => sleep(OUTLINE_POLL),
  });
}
