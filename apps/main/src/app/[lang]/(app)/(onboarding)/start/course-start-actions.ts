"use server";

import { redirect } from "@/i18n/navigation";
import { postAsLearner } from "@/lib/api/learner-api";
import { loginHref } from "@/lib/auth/login-href";
import { toGoalStartFailure } from "@/lib/goals/goal-limit-reason";
import {
  CHAPTER_PARAM,
  LOCALE_FIELD,
  MINUTES_PARAM,
  getCourseStartHref,
  readDailyMinutes,
} from "@/lib/public/public-hrefs";
import { logRefusedInput } from "@/lib/refused-input";
import { courseGoalStartInputSchema } from "@zoonk/core/goals/course-start-contract";
import { findCourseGoalStart } from "@zoonk/core/goals/start-course-goal";
import { type OnboardingOwnLevel } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type GoalLimit } from "@zoonk/learn/onboarding/onboarding-actions";
import { DEFAULT_LOCALE, type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";

const CREATED = 201;
const UNAUTHORIZED = 401;

const goalSchema = z.object({ id: z.string() });

export type CourseStartOutcome =
  | { goalId: string; next: "steps" | "today"; status: "started" }
  | ({ status: "limitReached" } & GoalLimit)
  | { status: "failed" | "signInRequired" };

function toRefusedOutcome({
  json,
  status,
}: {
  json: unknown;
  status: number | null;
}): CourseStartOutcome {
  if (status === UNAUTHORIZED) {
    return { status: "signInRequired" };
  }

  return toGoalStartFailure(json);
}

export async function startCourseAction({
  chapterId,
  courseId,
  dailyMinutes,
  language,
  level,
  timeZone,
}: {
  chapterId?: string | null;
  courseId: string;
  dailyMinutes?: number | null;
  language: string;
  level?: OnboardingOwnLevel | null;
  timeZone?: string;
}): Promise<CourseStartOutcome> {
  const input = courseGoalStartInputSchema.safeParse({
    chapterId: chapterId ?? undefined,
    dailyMinutes: dailyMinutes ?? undefined,
    language,
    level,
    timeZone,
  });

  if (!input.success || !isUuid(courseId)) {
    logRefusedInput("startCourseAction", input.error);
    return { status: "failed" };
  }

  const response = await postAsLearner({
    body: input.data,
    path: `/v1/courses/${encodeURIComponent(courseId)}/goals`,
  });

  if (!response.ok) {
    return toRefusedOutcome(response);
  }

  const goal = goalSchema.safeParse(response.json).data;

  if (!goal) {
    return { status: "failed" };
  }

  if (response.status === CREATED) {
    return { goalId: goal.id, next: "steps", status: "started" };
  }

  const existing = await findCourseGoalStart(courseId);

  return {
    goalId: goal.id,
    next: existing && (existing.inOnboarding || !existing.isActive) ? "steps" : "today",
    status: "started",
  };
}

function readField(formData: FormData, name: string): string | null {
  const value = formData.get(name);
  return typeof value === "string" && value ? value : null;
}

function getFormDestination({
  locale,
  outcome,
  start,
}: {
  locale: SupportedLocale;
  outcome: CourseStartOutcome;
  start: Parameters<typeof getCourseStartHref>[0];
}) {
  switch (outcome.status) {
    case "started":
      return outcome.next === "today" ? "/today" : `/start/${outcome.goalId}`;
    case "signInRequired":
      return loginHref({ locale, next: getCourseStartHref(start) });
    case "limitReached":
    case "failed": {
      const error = outcome.status === "limitReached" ? outcome.reason : outcome.status;
      return getCourseStartHref({ ...start, error });
    }
    default:
      return outcome satisfies never;
  }
}

/** Without JavaScript, someone without a session is asked to log in first: a guest is made in the browser. */
export async function startCourseFormAction(formData: FormData): Promise<void> {
  const courseId = readField(formData, "courseId") ?? "";
  const chapterId = readField(formData, CHAPTER_PARAM);
  const minutes = readDailyMinutes(readField(formData, MINUTES_PARAM) ?? undefined);
  const language = readField(formData, LOCALE_FIELD) ?? "";
  const locale = isValidLocale(language) ? language : DEFAULT_LOCALE;

  const outcome = await startCourseAction({
    chapterId,
    courseId,
    dailyMinutes: minutes,
    language: locale,
  });

  redirect({
    href: getFormDestination({ locale, outcome, start: { chapterId, courseId, minutes } }),
    locale,
  });
}
