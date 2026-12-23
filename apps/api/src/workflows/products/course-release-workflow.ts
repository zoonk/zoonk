import { isUnusableOutput } from "@zoonk/ai/unusable-output";
import { type CourseReleaseState } from "@zoonk/core/library/products/course-release";
import { chunk } from "@zoonk/utils/chunk";
import { getWorkflowMetadata, sleep } from "workflow";
import { start } from "workflow/api";
import { repeatUntil } from "../_shared/repeat-until";
import { startApprovedRewrites } from "../lessons/start-approved-rewrites";
import { flaggedContentWorkflow } from "../review-flags/flagged-content-workflow";
import { type ReleaseRun, moveCourse } from "./move-course";
import {
  compareReleaseStep,
  loadCourseReleaseStep,
  loadReleaseComparisonStep,
  proposeCourseReleaseStep,
  recordUncomparableReleaseStep,
  refreshReleasePagesStep,
} from "./steps/course-release-steps";

/** The most lessons `flaggedContentWorkflow` prepares in one run. */
const FLAGS_PER_REWRITE = 10;
/** Releases one run applies; the daily sweep starts a new run for any left. */
const MAX_RELEASES = 5;
const REWRITE_WAIT = "30m";
const MAX_REWRITE_WAITS = 12;

type Behind = Extract<CourseReleaseState, { status: "behind" }>;

type Comparison = Awaited<ReturnType<typeof compareReleaseStep>>;

type CourseReleaseResult = {
  releasesApplied: number;
  status: CourseReleaseState["status"] | "uncomparable";
};

/** The last release's rewrites finish before the next comparison reads the course's lessons. */
function waitForRewrites(courseId: string): Promise<CourseReleaseState> {
  return repeatUntil<CourseReleaseState>({
    done: (state) => state.status !== "rewriting",
    run: () => loadCourseReleaseStep(courseId),
    times: MAX_REWRITE_WAITS,
    wait: () => sleep(REWRITE_WAIT),
  });
}

async function startRewrites(flagIds: readonly string[]): Promise<void> {
  const batches = chunk(flagIds, FLAGS_PER_REWRITE);

  await Promise.all(batches.map((batch) => start(flaggedContentWorkflow, [{ flagIds: batch }])));
}

/**
 * Null when the release has no notes page. A comparison that fails for good, such as when the
 * model refuses the notes, is recorded and the course keeps its release until those notes change.
 */
async function compareRelease({
  state,
  ...run
}: ReleaseRun & { state: Behind }): Promise<Comparison | null | "uncomparable"> {
  const notes = await loadReleaseComparisonStep({ courseId: run.courseId, state });

  if (notes.status !== "ready") {
    return notes.status === "missing" ? null : "uncomparable";
  }

  return compareReleaseStep({ input: notes.input, workflowRunId: run.workflowRunId }).catch(
    async (error: unknown) => {
      if (!isUnusableOutput(error)) {
        throw error;
      }

      await recordUncomparableReleaseStep({
        contentHash: notes.input.page.contentHash,
        courseId: run.courseId,
        releaseId: state.toReleaseId,
      });

      return "uncomparable" as const;
    },
  );
}

/** `moved` when the course moved meanwhile, `awaitingApproval` when its company decides first. */
async function applyRelease({
  state,
  ...run
}: ReleaseRun & { state: Behind }): Promise<
  "advanced" | "awaitingApproval" | "moved" | "uncomparable"
> {
  await refreshReleasePagesStep(state.pageSourceIds);

  const comparison = await compareRelease({ ...run, state });

  if (comparison === "uncomparable") {
    return comparison;
  }

  if (comparison && state.asks) {
    const asked = await proposeCourseReleaseStep({
      ...state,
      comparison,
      courseId: run.courseId,
      organizationId: state.asks,
    });

    if (asked.status === "proposed") {
      return "awaitingApproval";
    }
  }

  const flagIds = await moveCourse({ ...run, comparison, state });

  if (!flagIds) {
    return "moved";
  }

  await startRewrites(flagIds);
  return "advanced";
}

/**
 * Moves a product's main course to its current release, one release at a time: one comparison of
 * the release notes with the course's lessons, a "What's new" chapter added to the course, then
 * the move itself, with the changed lessons rewritten in place. System work no learner waits on;
 * one run per course (`startCourseReleases`). A subscribed company's course only moves once an
 * admin approved it (`approvedRewritesWorkflow`).
 */
export async function courseReleaseWorkflow({
  courseId,
}: {
  courseId: string;
}): Promise<CourseReleaseResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();

  return repeatUntil<CourseReleaseResult>({
    done: (result) => result.status !== "behind",
    run: async (previous) => {
      const applied = previous?.releasesApplied ?? 0;
      const state = await waitForRewrites(courseId);

      if (state.status === "approved") {
        await startApprovedRewrites(state.batchId);
      }

      if (state.status !== "behind") {
        return { releasesApplied: applied, status: state.status };
      }

      const outcome = await applyRelease({ courseId, state, workflowRunId });

      if (outcome === "uncomparable" || outcome === "awaitingApproval") {
        return { releasesApplied: applied, status: outcome };
      }

      return { releasesApplied: applied + (outcome === "advanced" ? 1 : 0), status: "behind" };
    },
    times: MAX_RELEASES,
  });
}
