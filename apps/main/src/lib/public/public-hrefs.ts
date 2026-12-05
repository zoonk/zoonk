import { getPathname } from "@/i18n/navigation";
import { MAX_PICKABLE_DAILY_MINUTES, MIN_DAILY_MINUTES } from "@zoonk/core/plans/daily-minutes";
import { type SupportedLocale } from "@zoonk/utils/locale";

type ChapterHrefParams = { brandSlug: string; chapterSlug: string; courseSlug: string };

export function getChapterHref({ brandSlug, chapterSlug, courseSlug }: ChapterHrefParams) {
  return `/b/${brandSlug}/c/${courseSlug}/ch/${chapterSlug}` as const;
}

export function getLessonHref(params: ChapterHrefParams & { lessonSlug: string }) {
  return `${getChapterHref(params)}/l/${params.lessonSlug}` as const;
}

/** The URL contract with onboarding (`/start`): the goal text it opens with. */
export const GOAL_PARAM = "goal";

export function getGoalStartHref(goal: string) {
  return `/start?${GOAL_PARAM}=${encodeURIComponent(goal)}` as const;
}

/** Opening the start page never creates anything; its button does. */
export const CHAPTER_PARAM = "chapter";

export const MINUTES_PARAM = "minutes";

/** A Server Action has no route params to read the page's language from, so the start form sends it. */
export const LOCALE_FIELD = "locale";

/** Why the last start failed, so the page says so after a redirect without JavaScript. */
export const COURSE_START_ERROR_PARAM = "error";

export function readDailyMinutes(value: string | string[] | undefined): number | null {
  const minutes = typeof value === "string" && /^\d+$/u.test(value) ? Number(value) : null;

  return minutes !== null && minutes >= MIN_DAILY_MINUTES && minutes <= MAX_PICKABLE_DAILY_MINUTES
    ? minutes
    : null;
}

export function getCourseStartHref({
  chapterId,
  courseId,
  error,
  minutes,
}: {
  chapterId?: string | null;
  courseId: string;
  error?: string;
  minutes?: number | null;
}) {
  const query = new URLSearchParams();

  if (chapterId) {
    query.set(CHAPTER_PARAM, chapterId);
  }

  if (minutes) {
    query.set(MINUTES_PARAM, String(minutes));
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

/** The player opens with this answer checked, so the tap on the public page counts as the lesson's first step. */
export const FIRST_ANSWER_PARAM = "answer";

/**
 * Only a catalog path or one of the app's own places is read back, so the parameter can't send
 * anyone off the site.
 */
export const ORIGIN_PARAM = "from";

const CATALOG_PATH =
  /^\/b\/[^\s#/?]+\/c\/[^\s#/?]+(?:\/ch\/[^\s#/?]+(?:\/l\/[^\s#/?]+)?)?(?:#[\w-]+)?$/u;

const APP_ORIGINS = ["/today", "/completed-lessons", "/saved-lessons"] as const;

type AppOrigin = (typeof APP_ORIGINS)[number];

export type LessonOrigin = { kind: "app" | "catalog"; path: string };

function isAppOrigin(value: string): value is AppOrigin {
  return APP_ORIGINS.some((origin) => origin === value);
}

export function readLessonOrigin(value: string | string[] | undefined): LessonOrigin | null {
  if (typeof value !== "string") {
    return null;
  }

  if (isAppOrigin(value)) {
    return { kind: "app", path: value };
  }

  return CATALOG_PATH.test(value) ? { kind: "catalog", path: value } : null;
}

export function getLessonAgainHref({ lessonId, origin }: { lessonId: string; origin: AppOrigin }) {
  return withOrigin(`/learn/${lessonId}`, origin);
}

export function withOrigin(href: string, origin: string): string {
  const separator = href.includes("?") ? "&" : "?";
  return `${href}${separator}${ORIGIN_PARAM}=${encodeURIComponent(origin)}`;
}

export function getLessonPlayerPath({
  lessonId,
  locale,
}: {
  lessonId: string;
  locale: SupportedLocale;
}): string {
  return getPathname({ href: `/learn/${lessonId}`, locale });
}
