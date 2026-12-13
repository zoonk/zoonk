import { type SavedGoalOpening } from "@zoonk/core/goals/goal-opening";
import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import {
  type AudienceOpening,
  type GoalOpeningSkill,
} from "@zoonk/core/library/curriculum/opening-graph";
import { type GoalAudienceChoice } from "@zoonk/db/enums";
import { sleep } from "workflow";
import { start } from "workflow/api";
import { WorkflowRunCancelledError, WorkflowRunFailedError } from "workflow/errors";
import { trackGenerationFailedStep } from "../_shared/generation-failed-step";
import { repeatUntil } from "../_shared/repeat-until";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { readLessonStatusStep } from "../lessons/steps/read-lesson-status-step";
import { type Written, findOrWriteOpeningStart, writeOpening } from "./goal-opening-content";
import { type GoalRunContext } from "./goal-run-context";
import {
  type OpeningLesson,
  type OpeningLessonRequest,
  findReusableGoalOpeningStep,
  readSavedGoalOpeningStep,
  requestOpeningLessonStep,
  saveGoalOpeningStep,
} from "./steps/goal-opening-steps";
import { goalProgressStep } from "./steps/goal-progress-step";

const FOLLOW_WAIT = "5s";
const MAX_FOLLOWS = 36;

export type GoalOpening = {
  /**
   * The first skill the graph reads after its chapter is saved: this run's or an earlier run's.
   * Null when there is none, as when writing it failed.
   */
  skill: Promise<GoalOpeningSkill | null>;
  /** Settles once the first lesson's run started, or nothing will start one. */
  started: Promise<unknown>;
  /** Settles once the first lesson is ready, or once its run ended without it. */
  settled: Promise<unknown>;
};

/** Exams and languages keep their own fast starts; a course the learner started is already their plan. */
export function hasOpening({
  inputs,
  rebuild,
}: {
  inputs: GoalCurriculumInputs;
  rebuild: boolean;
}): boolean {
  return !rebuild && inputs.goal.kind === "learn" && !inputs.startedCourse;
}

async function saveOpeningLesson({
  context,
  inputs,
  opening,
  scope,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  opening: Written;
  scope: CurriculumScope;
}): Promise<SavedGoalOpening | null> {
  const { id: goalId, userId } = inputs.goal;
  const openingStart = await findOrWriteOpeningStart({ context, opening, scope, userId });

  return openingStart
    ? saveGoalOpeningStep({
        audience: scope.audience,
        country: scope.country ?? null,
        goalId,
        lessonId: openingStart.lessonId,
        opening: openingStart.opening,
      })
    : null;
}

async function followLesson(lessonId: string): Promise<boolean> {
  const status = await repeatUntil({
    done: (current) => current !== "generating",
    run: async () => {
      await sleep(FOLLOW_WAIT);
      return readLessonStatusStep(lessonId);
    },
    times: MAX_FOLLOWS,
  });

  return status === "ready";
}

type OpeningLessonWriting = { cache: OpeningLessonRequest["cache"]; ready: () => Promise<boolean> };

/** The goal's run goes on into the lesson's, so no follow-up is owed for it. */
async function writeOpeningLesson({
  context,
  goalId,
  lesson,
  userId,
}: {
  context: GoalRunContext;
  goalId: string;
  lesson: OpeningLesson;
  userId: string;
}): Promise<OpeningLessonWriting> {
  await goalProgressStep({
    entityId: goalId,
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    status: "started",
    step: "writeFirstLesson",
  });

  return startOpeningLesson({ context, lessonId: lesson.id, userId });
}

async function startOpeningLesson({
  context,
  lessonId,
  userId,
}: {
  context: GoalRunContext;
  lessonId: string;
  userId: string;
}): Promise<OpeningLessonWriting> {
  const request = await requestOpeningLessonStep({
    analytics: context.analytics,
    lessonId,
    userId,
  });

  if (request.status === "start") {
    // A lesson run claims the lesson's token itself, as a plan's do, and a duplicate ends busy.
    const run = await start(lessonContentWorkflow, [request.input]);

    return {
      cache: request.cache,
      ready: async () => {
        // A lesson run that failed reports itself, and one that was cancelled was stopped on purpose.
        const result = await run.returnValue.catch((error: unknown) => {
          if (WorkflowRunFailedError.is(error) || WorkflowRunCancelledError.is(error)) {
            return null;
          }

          throw error;
        });

        if (!result) {
          return false;
        }

        return result.status === "busy" ? followLesson(lessonId) : result.status === "ready";
      },
    };
  }

  if (request.status === "generating") {
    return { cache: request.cache, ready: () => followLesson(lessonId) };
  }

  return { cache: request.cache, ready: async () => request.status === "ready" };
}

async function reportReady({
  cache,
  goalId,
  lessonId,
  ready,
}: OpeningLessonWriting & { goalId: string; lessonId: string }): Promise<void> {
  if (await ready()) {
    await goalProgressStep(
      { entityId: goalId, lessonId, status: "completed", step: "firstLessonReady" },
      { cache },
    );
  }
}

/**
 * Picks and saves the learner's first skill, course and lesson, and starts writing the lesson,
 * while the skill graph is written from that first skill. An opening that fails leaves the graph
 * to pick the first lesson, as before.
 */
export function openGoal({
  context,
  inputs,
  scope,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  scope: CurriculumScope;
}): GoalOpening {
  const { goal } = inputs;
  const known = readSavedGoalOpeningStep(goal.id, scope.country ?? null, scope.audience);

  const reportOpeningFailure = async (error: unknown) => {
    await Promise.all([
      trackGenerationFailedStep({
        analytics: context.analytics,
        contentKind: "curriculum",
        task: "goal-opening",
      }),
      reportFromWorkflow("Preparing a goal's opening failed", { error }),
    ]);

    return null;
  };

  const saved = known
    .then(async (found) => {
      if (found) {
        return found;
      }

      const opening = await writeOpening({ context, inputs, scope });
      return saveOpeningLesson({ context, inputs, opening, scope });
    })
    .catch((error: unknown) => reportOpeningFailure(error));

  const writing = saved
    .then((opening) =>
      opening
        ? writeOpeningLesson({
            context,
            goalId: goal.id,
            lesson: opening.lesson,
            userId: goal.userId,
          })
        : null,
    )
    .catch(async (error: unknown) => {
      await reportFromWorkflow("Writing a goal's first lesson failed", { error });
      return null;
    });

  const settled = Promise.all([saved, writing])
    .then(([opening, ready]) =>
      opening && ready
        ? reportReady({ ...ready, goalId: goal.id, lessonId: opening.lesson.id })
        : null,
    )
    .catch(async (error: unknown) => {
      await reportFromWorkflow("Telling a learner their first lesson is ready failed", { error });
      return null;
    });

  return { settled, skill: saved.then((opening) => opening?.skill ?? null), started: writing };
}

export function stageAudienceOpening({
  audience,
  context,
  inputs,
  scope,
}: {
  audience: GoalAudienceChoice;
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  scope: CurriculumScope;
}): { playable: Promise<AudienceOpening>; skill: Promise<GoalOpeningSkill> } {
  const { userId } = inputs.goal;

  const started = findReusableGoalOpeningStep({ inputs, scope }).then(async (existing) => {
    if (existing) {
      return existing;
    }

    const opening = await writeOpening({ context, inputs, scope });
    const openingStart = await findOrWriteOpeningStart({ context, opening, scope, userId });

    if (!openingStart) {
      throw new Error("The audience rebuild couldn't prepare a replacement opening lesson.");
    }

    return openingStart;
  });

  const playable = started.then(async ({ lessonId, opening }) => {
    const lesson = await startOpeningLesson({ context, lessonId, userId });

    if (!(await lesson.ready())) {
      throw new Error("The audience rebuild's opening lesson isn't playable.");
    }

    return { audience, lessonId, skill: opening };
  });

  // oxlint-disable-next-line zoonk/no-silent-catch -- Keeps an early failure from crashing the run; the plan build awaits it and fails with it.
  void playable.catch(() => null);

  return { playable, skill: started.then(({ opening }) => opening) };
}
