import { PLAN_REFRESHES_AT_ONCE } from "@zoonk/core/plans/plan-refresh-waves";
import { type CourseLevel } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { inWaves } from "@zoonk/utils/waves";
import { getWorkflowMetadata, sleep } from "workflow";
import { start } from "workflow/api";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { retryPlanConflicts } from "../_shared/plan-conflict-retry";
import { startOnce, waitForRun } from "../_shared/run-token";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { claimCourseWhenFree } from "../courses/claim-course-when-free";
import { listUntaggedCourseSkillsStep } from "../courses/steps/course-outline-steps";
import { getSkillLevelsToken, skillLevelsWorkflow } from "../language/skill-levels-workflow";
import {
  type CourseBands,
  deleteUnplacedBandsStep,
  listBandsToRewriteStep,
  listPlansBehindStep,
  loadBandRewriteStep,
  matchOldChaptersStep,
  placeBandStep,
  relayPlanStep,
  releaseCourseStep,
  saveBandStep,
  writeBandStep,
} from "./steps/language-course-repair-steps";

const COURSES_AT_ONCE = 4;
const BUSY_WAIT = "15s";
const MAX_CLAIM_TRIES = 40;

async function rewriteBand({
  courseId,
  level,
  workflowRunId,
}: {
  courseId: string;
  level: CourseLevel;
  workflowRunId: string;
}): Promise<void> {
  const rewrite = await loadBandRewriteStep({ courseId, level });

  if (!rewrite) {
    return;
  }

  const { chapters, provenance } = await writeBandStep({ rewrite, workflowRunId });
  const matches = await matchOldChaptersStep({ chapters, rewrite, workflowRunId });
  const saved = await saveBandStep({ chapters, provenance, rewrite, workflowRunId });

  await deliverCourseContent(placeBandStep({ chapters: saved, courseId, level, matches }));
}

/** Lays out again the plans still on chapters that left this course, or any language course. */
async function relayPlans(courseId?: string): Promise<void> {
  const goalIds = await listPlansBehindStep(courseId);

  const relaid = await inWaves(goalIds, PLAN_REFRESHES_AT_ONCE, (goalId) =>
    safeAsync(() => retryPlanConflicts(relayPlanStep, goalId)),
  );

  const failures = relaid.flatMap(({ error }) => error ?? []);

  if (failures.length > 0) {
    await reportFromWorkflow("Laying a language plan out again failed", {
      details: { plans: failures.length },
      error: failures[0],
    });
  }
}

/**
 * Outlines one course's old bands again, one after the other, while the course stays as it was
 * until each is whole. A band that fails leaves its old chapters where they are.
 *
 * @public Tests run it whole.
 */
export async function languageCourseRewriteWorkflow({
  courseId,
  levels,
}: CourseBands): Promise<void> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();

  const { claimed } = await claimCourseWhenFree({
    courseId,
    tries: MAX_CLAIM_TRIES,
    wait: () => sleep(BUSY_WAIT),
    workflowRunId,
  });

  if (!claimed) {
    throw new Error(`Another run kept writing course ${courseId}`);
  }

  const failures: Error[] = [];

  try {
    await deleteUnplacedBandsStep(courseId);

    for (const level of levels) {
      // oxlint-disable-next-line no-await-in-loop -- Each band reads the titles of the ones before it.
      const { error } = await safeAsync(() => rewriteBand({ courseId, level, workflowRunId }));

      if (error) {
        failures.push(error);
      }
    }
  } finally {
    await deliverCourseContent(releaseCourseStep({ courseId, workflowRunId }));
  }

  await relayPlans(courseId);

  const skillIds = await listUntaggedCourseSkillsStep(courseId);

  if (skillIds.length > 0) {
    await startOnce(
      skillLevelsWorkflow,
      [{ skillIds, wait: "later" }],
      getSkillLevelsToken(courseId),
    );
  }

  const [failure] = failures;

  if (failure) {
    throw failure;
  }
}

/**
 * Outlines again every language band an older prompt wrote, the ones learners are on first, and lays
 * their plans out over the new chapters. What it finished isn't listed again, so starting it after
 * one that stopped does only what's left.
 */
async function languageCourseRepairWorkflow(): Promise<{ failed: string[] }> {
  "use workflow";

  // What an earlier run placed and stopped before laying out again.
  await relayPlans();

  const courses = await listBandsToRewriteStep();

  const written = await inWaves(courses, COURSES_AT_ONCE, async (bands) => {
    const run = await start(languageCourseRewriteWorkflow, [bands]);
    return (await waitForRun(run.runId)) ? [] : [bands.courseId];
  });

  return { failed: written.flat() };
}

export function startLanguageCourseRepair(): Promise<string> {
  return startOnce(languageCourseRepairWorkflow, [], "language-course-repair");
}
