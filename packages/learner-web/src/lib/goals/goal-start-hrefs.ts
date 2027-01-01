import { GOAL_PARAM } from "@zoonk/utils/typed-words-params";

export function getGoalStartHref(goal: string) {
  return `/start?${GOAL_PARAM}=${encodeURIComponent(goal)}` as const;
}

/** Opening the start page never creates anything; its button does. */
export const CHAPTER_PARAM = "chapter";

/** One of an exam page's jobs, phases or papers, by the name its button says. */
export const JOB_PARAM = "job";

/** A Server Action has no route params to read the page's language from, so the start form sends it. */
export const LOCALE_FIELD = "locale";

/** Why the last start failed, so the page says so after a redirect without JavaScript. */
export const COURSE_START_ERROR_PARAM = "error";

export function getCourseStartHref({
  chapterId,
  courseId,
  error,
  job,
}: {
  chapterId?: string | null;
  courseId: string;
  error?: string;
  job?: string | null;
}) {
  const query = new URLSearchParams();

  if (chapterId) {
    query.set(CHAPTER_PARAM, chapterId);
  }

  if (job) {
    query.set(JOB_PARAM, job);
  }

  if (error) {
    query.set(COURSE_START_ERROR_PARAM, error);
  }

  const search = query.toString();

  return search
    ? (`/start/course/${courseId}?${search}` as const)
    : (`/start/course/${courseId}` as const);
}

export const PLAN_PARAM = "plan";

export function getPlanLinkStartHref(planId: string) {
  return `/start?${PLAN_PARAM}=${planId}` as const;
}

export function getGoalSetupHref(goalId: string) {
  return `/start/${goalId}` as const;
}
