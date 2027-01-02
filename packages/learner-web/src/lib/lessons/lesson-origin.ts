import { type SupportedLocale } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { getPathname } from "../../i18n/navigation";
import { getGoalSetupHref } from "../goals/goal-start-hrefs";

/** The player opens with this answer checked, so the tap on the public page counts as the lesson's first step. */
export const FIRST_ANSWER_PARAM = "answer";

/**
 * Only a catalog path or one of the app's own places is read back, so the parameter can't send
 * anyone off the site. Where a lesson was opened from also says how it ends: one tried from where a
 * goal starts (`entry`) offers to build a plan, and one opened from a goal's setup or from Learn
 * before its plan (`wait`) counts for that goal and leads back where it was opened.
 */
export const ORIGIN_PARAM = "from";

/** The goal a lesson opened from Learn is for, since Learn's path doesn't name it. */
export const LESSON_GOAL_PARAM = "goal";

const LEARN_PATH = "/learn";

const CATALOG_PATH =
  /^\/b\/[^\s#/?]+\/c\/[^\s#/?]+(?:\/ch\/[^\s#/?]+(?:\/l\/[^\s#/?]+)?)?(?:#[\w-]+)?$/u;

const APP_ORIGINS = ["/learn", "/lessons", "/lessons?tab=saved"] as const;

type AppOrigin = (typeof APP_ORIGINS)[number];

/** Where a goal is typed. Learn is one too while the learner has no goal. */
const ENTRY_ORIGINS = ["/", "/start", "/buddy", "/solutions/language-learning"] as const;

export type EntryOrigin = (typeof ENTRY_ORIGINS)[number] | "/learn";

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

  if (value === LEARN_PATH && typeof goal === "string" && isUuid(goal)) {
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

/** Where a goal's lesson was opened: its setup, or Learn while it shows the goal's wait. */
export type GoalPlace = { goalId: string; home?: boolean };

export function getGoalPlaceHref({ goalId, home = false }: GoalPlace) {
  return home ? LEARN_PATH : getGoalSetupHref(goalId);
}

/** A lesson opened for a goal: the start counts for that goal, and the lesson leads back to the place. */
export function getGoalLessonHref({ lessonId, place }: { lessonId: string; place: GoalPlace }) {
  const href = withOrigin(`/learn/${lessonId}`, getGoalPlaceHref(place));
  return place.home ? `${href}&${LESSON_GOAL_PARAM}=${place.goalId}` : href;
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
