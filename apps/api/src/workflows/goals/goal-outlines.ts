import { type CourseOutlineNeed } from "@zoonk/core/library/curriculum/curriculum-scope";
import { start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { startOnce } from "../_shared/run-token";
import { courseOutlineWorkflow } from "../courses/course-outline-workflow";
import { ensureGoalExamWordsStep } from "../research/steps/exam-words-steps";
import { listGoalPreparationStep } from "../sessions/steps/session-preparation-steps";
import { type GoalRunContext } from "./goal-run-context";
import {
  endLessonsAskStep,
  listPlanOutlineNeedsStep,
  listSkillExtensionsStep,
  readPlanFirstSkillStep,
} from "./steps/goal-lookahead-steps";

type PlanOutline = CourseOutlineNeed & { background: boolean; waitedSkillId?: string };

/** Waits for every start, so the outlines that did start count, then fails like the first that didn't. */
export async function startAll(starts: readonly Promise<unknown>[]): Promise<void> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The first failed start is rethrown and fails the caller; the outlines it couldn't start stay owed with it.
  const results = await Promise.allSettled(starts);

  const failed = results.find(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );

  if (failed) {
    throw failed.reason;
  }
}

/**
 * Ends the learner's ask once its preparation is done, failed or not, unless it started an outline
 * for a course the day needs. `run` records the courses whose outlines it started.
 */
export async function whileLessonsAsked<T>({
  goalId,
  lessonsAskedAt,
  run,
}: {
  goalId: string;
  lessonsAskedAt?: number | null;
  run: (started: string[]) => Promise<T>;
}): Promise<T> {
  const started: string[] = [];

  try {
    return await run(started);
  } finally {
    if (lessonsAskedAt) {
      await endLessonsAskStep({ askedAt: lessonsAskedAt, goalId, startedCourseIds: started });
    }
  }
}

export async function startOutlines({
  context,
  courses,
  firstSkillId,
  forGuest,
  started = [],
}: {
  context: GoalRunContext;
  courses: CourseOutlineNeed[];
  firstSkillId: string | null;
  forGuest: boolean;
  started?: string[];
}) {
  await startAll(
    courses.map(async (course) => {
      await start(courseOutlineWorkflow, [
        {
          ...course,
          analytics: context.analytics,
          forGuest,
          waitedSkillId: firstSkillId ?? undefined,
        },
      ]);

      started.push(course.courseId);
    }),
  );
}

export async function outlinePlanAhead({
  context,
  forGuest,
  goalId,
  userId,
}: {
  context: GoalRunContext;
  forGuest: boolean;
  goalId: string;
  userId: string;
}) {
  const { standInSkillIds } = await listGoalPreparationStep({ goalId, userId });

  if (standInSkillIds.length === 0) {
    return;
  }

  const outlines = await listPlanOutlines({ goalId, skillIds: standInSkillIds });

  await startAll(
    outlines.map((outline) =>
      startPlanOutline({ analytics: context.analytics, forGuest, outline }),
    ),
  );
}

function includesSkill(course: CourseOutlineNeed, skillId: string) {
  return course.bands.some(
    (band) =>
      band.skills.some((skill) => skill.id === skillId) ||
      band.extend?.some(({ skill }) => skill.id === skillId),
  );
}

function mergeCourseRequests(requests: readonly CourseOutlineNeed[]): CourseOutlineNeed[] {
  return [...Map.groupBy(requests, (request) => request.courseId).values()].flatMap(
    ([first, ...rest]) =>
      first ? [{ ...first, bands: [...first.bands, ...rest.flatMap((item) => item.bands)] }] : [],
  );
}

export async function listPlanOutlines({
  goalId,
  skillIds,
}: {
  goalId: string;
  skillIds: string[];
}): Promise<PlanOutline[]> {
  await ensureGoalExamWordsStep(goalId);

  const [extensions, needs, firstSkillId] = await Promise.all([
    listSkillExtensionsStep({ goalId, skillIds }),
    listPlanOutlineNeedsStep({ goalId, skillIds }),
    readPlanFirstSkillStep(goalId),
  ]);

  return mergeCourseRequests([...extensions, ...needs]).map((course) => {
    const waitedSkillId =
      firstSkillId && includesSkill(course, firstSkillId) ? firstSkillId : undefined;

    return { ...course, background: !waitedSkillId, waitedSkillId };
  });
}

export async function startPlanOutline({
  analytics,
  forGuest,
  outline,
  token,
}: {
  analytics: ContentAnalytics;
  forGuest?: boolean;
  outline: PlanOutline;
  token?: string;
}) {
  const input = { ...outline, analytics, forGuest };

  if (token) {
    return startOnce(courseOutlineWorkflow, [input], token);
  }

  const run = await start(courseOutlineWorkflow, [input]);
  return run.runId;
}
