/** The URL contract with onboarding (`/start`): the goal text it opens with. */
export const GOAL_PARAM = "goal";

export function getGoalStartHref(goal: string) {
  return `/start?${GOAL_PARAM}=${encodeURIComponent(goal)}` as const;
}

/** Opening the start page never creates anything; its button does. */
export const CHAPTER_PARAM = "chapter";

/** A Server Action has no route params to read the page's language from, so the start form sends it. */
export const LOCALE_FIELD = "locale";

/** Why the last start failed, so the page says so after a redirect without JavaScript. */
export const COURSE_START_ERROR_PARAM = "error";

export function getCourseStartHref({
  chapterId,
  courseId,
  error,
}: {
  chapterId?: string | null;
  courseId: string;
  error?: string;
}) {
  const query = new URLSearchParams();

  if (chapterId) {
    query.set(CHAPTER_PARAM, chapterId);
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

export function getPlanLinkStartHref({ goal, planId }: { goal: string; planId: string }) {
  return `/start?${GOAL_PARAM}=${encodeURIComponent(goal)}&${PLAN_PARAM}=${planId}` as const;
}

export function getGoalSetupHref(goalId: string) {
  return `/start/${goalId}` as const;
}
