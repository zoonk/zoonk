import { MASTERY_LEVELS } from "@zoonk/core/library/courses/course-levels";
import {
  type CourseBandNeed,
  joinLevelBands,
} from "@zoonk/core/library/curriculum/curriculum-scope";
import { COURSE_OUTLINE_READY_STEP } from "@zoonk/core/library/generation/generation-steps";
import { type StepStreamMessage, WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { getWorkflowMetadata, sleep } from "workflow";
import { type Run, start } from "workflow/api";
import { repeatUntil } from "../_shared/repeat-until";
import { claimRunToken, startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { getSkillLevelsToken, skillLevelsWorkflow } from "../language/skill-levels-workflow";
import { startGoalCovers } from "../lessons/lesson-covers-workflow";
import { waitForMaterialReading } from "../research/wait-for-material-reading";
import { claimCourseWhenFree } from "./claim-course-when-free";
import {
  type CourseOutlineContext,
  type CourseOutlineInput,
  type CourseOutlineResult,
} from "./course-outline-run";
import { WRITTEN_AHEAD, getCourseOutlineToken } from "./outline-tokens";
import { startIconEarly, startSharedCourseWork } from "./shared-course-work";
import {
  type CourseOutlineStreamStep,
  claimNextCourseLevelStep,
  courseOutlineProgressStep,
  listCoursesOwingLevelsStep,
  listUntaggedCourseSkillsStep,
  planOutlineBandStep,
} from "./steps/course-outline-steps";
import { endSkillOutlineAskStep } from "./steps/skill-outline-ask-step";
import { waitForOutline } from "./wait-for-outline";
import { writeClaimedBands } from "./write-course-bands";

/** Each turn waits for a whole run, so a request still missing bands after this many is stuck, not busy. */
const MAX_OUTLINE_TURNS = 10;
const MAX_CLAIM_TRIES = 20;

async function takeNextTurn({
  attempt,
  input,
  status,
}: {
  attempt: number;
  input: CourseOutlineInput;
  status: "busy" | "joined";
}): Promise<CourseOutlineResult> {
  if (attempt >= MAX_OUTLINE_TURNS) {
    throw new Error(
      `Course ${input.courseId} still missing bands after ${MAX_OUTLINE_TURNS} turns behind other runs`,
    );
  }

  const next = await start(courseOutlineWorkflow, [{ ...input, attempt: attempt + 1 }]);
  return { nextRunId: next.runId, status };
}

async function planBands({
  context,
  needs,
}: {
  context: CourseOutlineContext;
  needs: readonly CourseBandNeed[];
}) {
  const plans = await Promise.all(
    joinLevelBands(needs).map((band) =>
      planOutlineBandStep({ band, courseId: context.courseId, scope: context.scope }),
    ),
  );

  return plans.filter((plan) => plan !== null);
}

async function outlineCourse({
  conflict,
  context,
  input,
}: {
  conflict: Run<unknown> | null;
  context: CourseOutlineContext;
  input: CourseOutlineInput;
}): Promise<CourseOutlineResult> {
  if (conflict) {
    await waitForRun(conflict.runId);

    const missing = await planBands({ context, needs: input.bands });

    return missing.length > 0
      ? takeNextTurn({ attempt: input.attempt ?? 0, input, status: "joined" })
      : { status: "joined" };
  }

  const iconStarted = settle("courseIconStart", [startIconEarly(context)]);

  return writeOutline({ context, input, workflowRunId: context.workflowRunId }).finally(
    () => iconStarted,
  );
}

function getLastEvent(result: CourseOutlineResult): StepStreamMessage<CourseOutlineStreamStep> {
  if ("nextRunId" in result && result.nextRunId) {
    return { entityId: result.nextRunId, status: "started", step: "joinCourseOutline" };
  }

  return { status: "completed", step: COURSE_OUTLINE_READY_STEP };
}

export async function courseOutlineWorkflow(
  input: CourseOutlineInput,
): Promise<CourseOutlineResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  let handedOn = false;
  let isMade = false;

  try {
    const { conflict } = await claimRunToken(
      getCourseOutlineToken(input.courseId),
      input.ahead ? WRITTEN_AHEAD : undefined,
    );

    await courseOutlineProgressStep(
      conflict
        ? { entityId: conflict.runId, status: "started", step: "joinCourseOutline" }
        : { status: "started", step: "writeCourseOutline" },
    );

    if (input.scope.ownerId) {
      await waitForMaterialReading({ courseId: input.courseId, kind: "course" });
    }

    const result = await outlineCourse({ conflict, context: { ...input, workflowRunId }, input });
    handedOn = Boolean("nextRunId" in result && result.nextRunId);
    isMade = !handedOn;
    await courseOutlineProgressStep(getLastEvent(result), { last: true });
    await finishCourseAhead({ input, status: result.status });
    await startCovers({ handedOn, input });
    return result;
  } catch (error) {
    await courseOutlineProgressStep(
      { reason: "aiGenerationFailed", status: "error", step: WORKFLOW_ERROR_STEP },
      { last: true },
    );

    throw error;
  } finally {
    if (input.ask && !handedOn) {
      await endSkillOutlineAskStep({ ask: input.ask, holdId: input.analytics?.holdId, isMade });
    }
  }
}

async function writeOutline({
  context,
  input,
  workflowRunId,
}: {
  context: CourseOutlineContext;
  input: CourseOutlineInput;
  workflowRunId: string;
}): Promise<CourseOutlineResult> {
  const plans = await planBands({ context, needs: input.bands });

  if (plans.length === 0) {
    await startSharedCourseWork(input);
    return { bandsWritten: 0, chapterIds: [], status: "written" };
  }

  const claim = await claimCourseWhenFree({
    courseId: input.courseId,
    tries: MAX_CLAIM_TRIES,
    workflowRunId,
  });

  if (!claim.claimed) {
    return takeNextTurn({ attempt: input.attempt ?? 0, input, status: "busy" });
  }

  const bands = claim.waited ? await planBands({ context, needs: input.bands }) : plans;
  const chapterIds = await writeClaimedBands({ bands, context });
  await startSharedCourseWork(input);

  return { bandsWritten: bands.length, chapterIds, status: "written" };
}

/** Longer than a run queued behind a level takes to notice it ended, so a learner's goes first. */
const LEARNERS_TURN = "30s";

function getCourseLevelsToken(courseId: string): string {
  return `course-levels:${courseId}`;
}

/** Whether to go on to the next level: false once none is left, or when this one failed. */
async function writeNextLevel(courseId: string): Promise<boolean> {
  const need = await claimNextCourseLevelStep(courseId);

  if (!need) {
    return false;
  }

  const run = await start(courseOutlineWorkflow, [{ ...need, ahead: true, background: true }]);
  return waitForOutline(run.runId);
}

/** A plan made from a language course's outline reads its skills' levels. */
async function tagLanguageSkills(courseId: string): Promise<void> {
  const skillIds = await listUntaggedCourseSkillsStep(courseId);

  if (skillIds.length > 0) {
    await startOnce(
      skillLevelsWorkflow,
      [{ skillIds, wait: "later" }],
      getSkillLevelsToken(courseId),
    );
  }
}

/**
 * Writes the levels a shared course misses, one run each, so every level sees the chapters of the
 * ones before it and a learner who needs the course meanwhile waits for one level at most. A level
 * that fails ends it, and the daily sweep tries again. It's the Library's own work: no learner's
 * goal or company's hold carries it.
 *
 * @public Tests run it whole.
 */
export async function courseLevelsWorkflow({ courseId }: { courseId: string }): Promise<void> {
  "use workflow";

  await repeatUntil({
    done: (goOn) => !goOn,
    run: () => writeNextLevel(courseId),
    times: MASTERY_LEVELS.length,
    wait: () => sleep(LEARNERS_TURN),
  });

  await tagLanguageSkills(courseId);
}

function startCourseLevels(courseId: string): Promise<string> {
  return startOnce(courseLevelsWorkflow, [{ courseId }], getCourseLevelsToken(courseId));
}

/** What fails here is left to the daily sweep: the learner's own chapters are already written. */
async function finishCourseAhead({
  input: { ahead, courseId, forGuest, scope },
  status,
}: {
  input: CourseOutlineInput;
  status: "busy" | "joined" | "written";
}): Promise<void> {
  if (status === "written" && !ahead && !forGuest && !scope.ownerId) {
    await settle("courseLevelsStart", [startCourseLevels(courseId)]);
  }
}

/** Only for the plan that asked: a level written ahead gets its covers when a plan comes near it. */
async function startCovers({
  handedOn,
  input: { ahead, analytics },
}: {
  handedOn: boolean;
  input: CourseOutlineInput;
}): Promise<void> {
  if (analytics?.goalId && !ahead && !handedOn) {
    await startGoalCovers({ goalId: analytics.goalId, platform: analytics.platform });
  }
}

/** Every existing course missing a level, and those a guest's or a failed run left unfinished. */
export async function writeOwedCourseLevels(): Promise<number> {
  const courseIds = await listCoursesOwingLevelsStep();
  await Promise.all(courseIds.map((courseId) => startCourseLevels(courseId)));

  return courseIds.length;
}
