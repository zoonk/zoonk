import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";

type ChapterHrefParams = { brandSlug: string; chapterSlug: string; courseSlug: string };

export function getChapterHref({ brandSlug, chapterSlug, courseSlug }: ChapterHrefParams) {
  return `/b/${brandSlug}/c/${courseSlug}/ch/${chapterSlug}` as const;
}

export function getLessonHref(params: ChapterHrefParams & { lessonSlug: string }) {
  return `${getChapterHref(params)}/l/${params.lessonSlug}` as const;
}

/** The URL contract with onboarding (`/start`): the goal text it opens with. */
export const GOAL_PARAM = "goal";

/** The words a free tool's page opens with in its box, carried from an example on another page. */
export const TOOL_WORDS_PARAM = "words";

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

/** The player opens with this answer checked, so the tap on the public page counts as the lesson's first step. */
export const FIRST_ANSWER_PARAM = "answer";

/**
 * Only a catalog path or one of the app's own places is read back, so the parameter can't send
 * anyone off the site. Where a lesson was opened from also says how it ends: one tried from where a
 * goal starts (`entry`) offers to build a plan, and one opened from a goal's setup or from Today
 * before its plan (`wait`) counts for that goal and leads back where it was opened.
 */
export const ORIGIN_PARAM = "from";

/** The goal a lesson opened from Today is for, since Today's path doesn't name it. */
export const LESSON_GOAL_PARAM = "goal";

export const TODAY_PATH = "/today";

const CATALOG_PATH =
  /^\/b\/[^\s#/?]+\/c\/[^\s#/?]+(?:\/ch\/[^\s#/?]+(?:\/l\/[^\s#/?]+)?)?(?:#[\w-]+)?$/u;

const APP_ORIGINS = ["/today", "/lessons", "/lessons?tab=saved"] as const;

type AppOrigin = (typeof APP_ORIGINS)[number];

/** Where a goal is typed. Today is one too while the learner has no goal. */
const ENTRY_ORIGINS = ["/", "/start", "/buddy"] as const;

export type EntryOrigin = (typeof ENTRY_ORIGINS)[number] | "/today";

const WAIT_PATH = /^\/start\/(?<goalId>[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})$/u;

export type LessonOrigin =
  | { kind: "app" | "catalog" | "entry"; path: string }
  | { goalId: string; kind: "wait"; path: string };

function isAppOrigin(value: string): value is AppOrigin {
  return APP_ORIGINS.some((origin) => origin === value);
}

export function readLessonOrigin(
  value: string | string[] | undefined,
  goal?: string | string[],
): LessonOrigin | null {
  if (typeof value !== "string") {
    return null;
  }

  if (value === TODAY_PATH && typeof goal === "string" && isUuid(goal)) {
    return { goalId: goal, kind: "wait", path: value };
  }

  if (isAppOrigin(value)) {
    return { kind: "app", path: value };
  }

  if (ENTRY_ORIGINS.some((origin) => origin === value)) {
    return { kind: "entry", path: value };
  }

  const goalId = WAIT_PATH.exec(value)?.groups?.goalId;

  if (goalId) {
    return { goalId, kind: "wait", path: value };
  }

  return CATALOG_PATH.test(value) ? { kind: "catalog", path: value } : null;
}

export function getGoalSetupHref(goalId: string) {
  return `/start/${goalId}` as const;
}

/** Where a goal's lesson was opened: its setup, or Today while Today shows the goal's wait. */
export type GoalPlace = { goalId: string; today?: boolean };

export function getGoalPlaceHref({ goalId, today = false }: GoalPlace) {
  return today ? TODAY_PATH : getGoalSetupHref(goalId);
}

/** A lesson opened for a goal: the start counts for that goal, and the lesson leads back to the place. */
export function getGoalLessonHref({ lessonId, place }: { lessonId: string; place: GoalPlace }) {
  const href = withOrigin(`/learn/${lessonId}`, getGoalPlaceHref(place));
  return place.today ? `${href}&${LESSON_GOAL_PARAM}=${place.goalId}` : href;
}

export function getReadyLessonHref({
  lessonId,
  origin,
}: {
  lessonId: string;
  origin: EntryOrigin | GoalPlace;
}) {
  return typeof origin === "string"
    ? withOrigin(`/learn/${lessonId}`, origin)
    : getGoalLessonHref({ lessonId, place: origin });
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
