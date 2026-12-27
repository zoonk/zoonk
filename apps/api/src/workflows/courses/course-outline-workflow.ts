import {
  type BandPlan,
  toChapterMoves,
  toChapterPosition,
} from "@zoonk/core/library/curriculum/band-outline";
import {
  type CourseBandNeed,
  type CourseOutlineNeed,
  joinLevelBands,
} from "@zoonk/core/library/curriculum/curriculum-scope";
import { COURSE_OUTLINE_READY_STEP } from "@zoonk/core/library/generation/generation-steps";
import { type SkillOutlineAskRef } from "@zoonk/core/lookahead/skill-outline-ask";
import { type StepStreamMessage, WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { getWorkflowMetadata, sleep } from "workflow";
import { type Run, start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { trackGenerationFailedStep } from "../_shared/generation-failed-step";
import { claimRunToken, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { waitForMaterialReading } from "../research/wait-for-material-reading";
import { claimCourseWhenFree } from "./claim-course-when-free";
import { getCourseOutlineToken } from "./outline-tokens";
import { replanWaitingGoals } from "./replan-waiting-goals";
import { startIconEarly, startSharedCourseWork, tagCourseSkills } from "./shared-course-work";
import {
  type CourseOutlineStreamStep,
  claimNextCourseLevelStep,
  courseOutlineProgressStep,
  coverBandSkillsStep,
  finishCourseOutlineStep,
  listCoursesOwingLevelsStep,
  placeChaptersAfterStep,
  planOutlineBandStep,
  saveOutlineChapterStep,
  writeOutlineBandStep,
} from "./steps/course-outline-steps";
import { endSkillOutlineAskStep } from "./steps/skill-outline-ask-step";

export type CourseOutlineInput = CourseOutlineNeed & {
  analytics?: ContentAnalytics;
  /** The learner's ask that started this run; the run that ends the chain, written or not, ends it. */
  ask?: SkillOutlineAskRef;
  waitedSkillId?: string;
  background?: boolean;
  attempt?: number;
  /** A guest's goal leaves the course's background work to a learner with an account, for the guests' daily budget. */
  forGuest?: boolean;
};

export type CourseOutlineResult =
  | { nextRunId?: string; status: "busy" | "joined" }
  | { bandsWritten: number; chapterIds: string[]; status: "written" };

/** Each turn waits for a whole run, so a request still missing bands after this many is stuck, not busy. */
const MAX_OUTLINE_TURNS = 10;
const BUSY_WAIT = "15s";
const MAX_CLAIM_TRIES = 20;

type RunContext = Omit<CourseOutlineInput, "attempt" | "bands"> & { workflowRunId: string };

async function writeBand({ context, plan: needed }: { context: RunContext; plan: BandPlan }) {
  const { anchors, plan, taughtSkillIds } = await deliverCourseContent(
    coverBandSkillsStep({ ...context, plan: needed }),
  );

  if (taughtSkillIds.length > 0) {
    await replanWaitingGoals({ context, goalIds: [], skillIds: taughtSkillIds });
  }

  // A level asked for whole names no skills: only one whose every skill turned out taught is done.
  const asksForSkills = needed.skills.length > 0 || needed.extensions.length > 0;

  if (asksForSkills && plan.skills.length === 0 && plan.extensions.length === 0) {
    return [];
  }

  const { chapters, early, provenance } = await writeOutlineBandStep({ ...context, plan });
  const skills = [...plan.skills, ...plan.extensions.map((extension) => extension.skill)];

  // oxlint-disable-next-line zoonk/no-silent-catch -- The first failed chapter is rethrown below, once the saved ones keep their place, and fails the run.
  const results = await Promise.allSettled(
    chapters.map(async (chapter, index) => {
      const { chapterId, kept } = await deliverCourseContent(
        saveOutlineChapterStep({
          ...context,
          chapter,
          goalSkills: skills,
          level: plan.level,
          position: toChapterPosition({ early, index, plan }),
          provenance,
        }),
      );

      return { chapterId, kept, skillKeys: chapter.skillKeys };
    }),
  );

  const saved = results.map((result) => (result.status === "fulfilled" ? result.value : null));
  const waited = plan.skills.filter((skill) => skill.id === context.waitedSkillId);

  const inOrder = early
    ? saved.toSpliced(early.position - plan.nextPosition, 0, {
        chapterId: early.chapterId,
        kept: false,
        skillKeys: waited.map((skill) => skill.key),
      })
    : saved;

  const written = inOrder.filter((chapter) => chapter !== null);

  const moves = toChapterMoves({ anchors, plan, written });

  // Chapters already saved, the one learners already have included, keep their place if another fails.
  if (moves.length > 0) {
    await deliverCourseContent(
      placeChaptersAfterStep({ courseId: context.courseId, level: plan.level, moves }),
    );
  }

  const failed = results.find((result) => result.status === "rejected");

  if (failed) {
    throw failed.reason;
  }

  await replanWaitingGoals({
    context,
    goalIds: early?.goalIds ?? [],
    skillIds: skills.map((skill) => skill.id),
  });

  return written.map((chapter) => chapter.chapterId);
}

async function writeBands({
  bands,
  context,
}: {
  bands: readonly BandPlan[];
  context: RunContext;
}): Promise<string[]> {
  const written = await Promise.all(bands.map((plan) => writeBand({ context, plan })));
  return written.flat();
}

async function writeClaimedBands({
  bands,
  context,
}: {
  bands: readonly BandPlan[];
  context: RunContext;
}): Promise<string[]> {
  const { analytics, courseId, workflowRunId } = context;

  try {
    const chapterIds = await writeBands({ bands, context });

    await deliverCourseContent(
      finishCourseOutlineStep({ courseId, status: "completed", workflowRunId }),
    );

    return chapterIds;
  } catch (error) {
    await Promise.all([
      deliverCourseContent(finishCourseOutlineStep({ courseId, status: "failed", workflowRunId })),
      trackGenerationFailedStep({ analytics, contentKind: "course", task: "course-outline" }),
    ]);

    throw error;
  } finally {
    await replanWaitingGoals({
      context,
      goalIds: [],
      skillIds: bands.flatMap((plan) => [
        ...plan.skills.map((skill) => skill.id),
        ...plan.extensions.map(({ skill }) => skill.id),
      ]),
    });
  }
}

/**
 * One level per run, each seeing the chapters of the ones before it, so a learner who needs the
 * course meanwhile waits for one level at most. It's the Library's own work: no learner's goal or
 * company's hold carries it.
 */
async function startNextCourseLevel(courseId: string): Promise<boolean> {
  const need = await claimNextCourseLevelStep(courseId);

  if (need) {
    await start(courseOutlineWorkflow, [{ ...need, background: true }]);
  }

  return need !== null;
}

/** Every existing course missing a level, and those whose level a guest's or a failed run left. */
export async function writeOwedCourseLevels(): Promise<number> {
  const courseIds = await listCoursesOwingLevelsStep();
  await Promise.all(courseIds.map((courseId) => startNextCourseLevel(courseId)));

  return courseIds.length;
}

/** What fails here is left to the daily sweep: the learner's own chapters are already written. */
async function continueSharedCourse({
  input: { courseId, forGuest, scope },
  result,
}: {
  input: CourseOutlineInput;
  result: CourseOutlineResult;
}): Promise<void> {
  if (result.status !== "written" || scope.ownerId || forGuest) {
    return;
  }

  const [next] = await settle("nextCourseLevel", [startNextCourseLevel(courseId)]);

  if (scope.targetLanguage && next.status === "fulfilled" && !next.value) {
    await settle("courseSkillLevels", [tagCourseSkills(courseId)]);
  }
}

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
  context: RunContext;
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
  context: RunContext;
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

  try {
    const { conflict } = await claimRunToken(getCourseOutlineToken(input.courseId));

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
    await courseOutlineProgressStep(getLastEvent(result), { last: true });
    await continueSharedCourse({ input, result });
    return result;
  } catch (error) {
    await courseOutlineProgressStep(
      { reason: "aiGenerationFailed", status: "error", step: WORKFLOW_ERROR_STEP },
      { last: true },
    );

    throw error;
  } finally {
    if (input.ask && !handedOn) {
      await endSkillOutlineAskStep(input.ask);
    }
  }
}

async function writeOutline({
  context,
  input,
  workflowRunId,
}: {
  context: RunContext;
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
    wait: () => sleep(BUSY_WAIT),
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
