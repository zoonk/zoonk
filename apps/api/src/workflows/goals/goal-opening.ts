import { type OpeningStart, type SavedGoalOpening } from "@zoonk/core/goals/goal-opening";
import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import {
  type AudienceOpening,
  type GoalOpeningSkill,
} from "@zoonk/core/library/curriculum/opening-graph";
import { type GoalAudienceChoice } from "@zoonk/db/enums";
import { sleep } from "workflow";
import { start } from "workflow/api";
import { ANSWERS_POLL, MAX_ANSWERS_POLLS } from "../_shared/answers-wait";
import { trackGenerationFailedStep } from "../_shared/generation-failed-step";
import { repeatUntil } from "../_shared/repeat-until";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import {
  followLesson,
  reportLessonReady,
  reportLessonWriting,
  waitForLessonRun,
} from "./first-lesson-progress";
import { findOrWriteOpeningStart, writeOpening } from "./goal-opening-content";
import { type GoalRunContext } from "./goal-run-context";
import { loadGoalCurriculumStep } from "./steps/goal-curriculum-steps";
import {
  type OpeningLesson,
  type OpeningLessonRequest,
  findGoalOpeningStep,
  findReusableGoalOpeningStep,
  hasGoalLanguageBandStep,
  readSavedGoalOpeningStep,
  readStartedGoalOpeningStep,
  requestOpeningLessonStep,
  saveGoalOpeningStep,
} from "./steps/goal-opening-steps";

export type GoalOpening = {
  lessonId: Promise<string | null>;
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

/** An exam starts on its own plan's first lesson, and a started course already is its plan. */
export function hasOpening({
  inputs,
  rebuild,
}: {
  inputs: GoalCurriculumInputs;
  rebuild: boolean;
}): boolean {
  return !rebuild && inputs.goal.kind !== "exam" && !inputs.startedCourse;
}

/**
 * A language's opening sits in the band its level answer names, and onboarding asks the level
 * first, so the opening waits for it while the graph, which every level shares, is written. False
 * when the learner hasn't answered by the end of the wait: an opening written then could land in
 * a band they answer while it's written, so their plan starts them instead.
 */
async function waitForLanguageLevel(inputs: GoalCurriculumInputs): Promise<boolean> {
  if (inputs.goal.kind !== "language" || !inputs.unansweredQuestions.includes("level")) {
    return true;
  }

  const loaded = await repeatUntil({
    done: (latest) => !latest?.unansweredQuestions.includes("level"),
    run: () => loadGoalCurriculumStep(inputs.goal.id),
    times: MAX_ANSWERS_POLLS,
    wait: () => sleep(ANSWERS_POLL),
  });

  return Boolean(loaded && !loaded.unansweredQuestions.includes("level"));
}

/** A language whose band the Library hasn't written yet opens like a learn goal, on one written now. */
const WRITES_OPENING: ReadonlySet<GoalCurriculumInputs["goal"]["kind"]> = new Set([
  "language",
  "learn",
]);

async function pickOpeningStart({
  context,
  inputs,
  scope,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  scope: CurriculumScope;
}): Promise<OpeningStart | null> {
  const { id: goalId, kind } = inputs.goal;
  const named = scope.ownerId ? null : await findGoalOpeningStep(goalId);

  if (named || !WRITES_OPENING.has(kind)) {
    return named;
  }

  // A learner who finished the band's first chapter starts where their plan does.
  if (kind === "language" && (await hasGoalLanguageBandStep(goalId))) {
    return null;
  }

  return findOrWriteOpeningStart({
    context,
    opening: await writeOpening({ context, inputs, scope }),
    scope,
    userId: inputs.goal.userId,
  });
}

async function saveOpeningLesson({
  context,
  inputs,
  scope,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  scope: CurriculumScope;
}): Promise<SavedGoalOpening | null> {
  const { id: goalId } = inputs.goal;
  const openingStart = await pickOpeningStart({ context, inputs, scope });

  return openingStart
    ? saveGoalOpeningStep({
        goalId,
        lessonId: openingStart.lessonId,
        opening: openingStart.opening,
        scope,
      })
    : null;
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
  await reportLessonWriting(goalId, lesson);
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

    return { cache: request.cache, ready: () => waitForLessonRun(run, lessonId) };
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
    await reportLessonReady(goalId, lessonId, cache);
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
  const known = readSavedGoalOpeningStep(goal.id, scope);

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

      if (!(await waitForLanguageLevel(inputs))) {
        return null;
      }

      return saveOpeningLesson({ context, inputs, scope });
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

  return {
    lessonId: saved.then((opening) => opening?.lesson.id ?? null),
    settled,
    skill: saved.then((opening) => opening?.skill ?? null),
    started: writing,
  };
}

/** Read again after this run picked one: a level answered since may have moved it. */
export async function readOwnOpening({
  goalId,
  opening,
  scope,
}: {
  goalId: string;
  opening: GoalOpening | null;
  scope: CurriculumScope;
}): Promise<GoalOpeningSkill | null> {
  await opening?.skill;

  const saved = await readSavedGoalOpeningStep(goalId, scope);

  return saved?.skill ?? null;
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

  const started = readStartedGoalOpeningStep(inputs.goal.id).then(async (kept) => {
    const existing = kept ?? (await findReusableGoalOpeningStep({ inputs, scope }));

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
