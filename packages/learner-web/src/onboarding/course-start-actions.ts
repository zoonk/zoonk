"use server";

import { coursePathStartInputSchema } from "@zoonk/core/goals/course-start-contract";
import { findCoursePathStart } from "@zoonk/core/goals/start-course-goal";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type OnboardingOwnLevel } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type GoalLimit, type GoalOpens } from "@zoonk/learn/onboarding/onboarding-actions";
import { parseFormField } from "@zoonk/utils/form";
import { DEFAULT_LOCALE, type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { redirect } from "../i18n/navigation";
import { postAsLearner } from "../lib/api/learner-api";
import { loginHref } from "../lib/auth/login-href";
import { toGoalStartFailure } from "../lib/goals/goal-limit-reason";
import { getGoalOpensHref } from "../lib/goals/goal-opens-href";
import { CHAPTER_PARAM, LOCALE_FIELD, getCourseStartHref } from "../lib/goals/goal-start-hrefs";
import { sentOnboardingMissionsSchema } from "../lib/onboarding-missions/sent-onboarding-missions";
import { logRefusedInput } from "../lib/refused-input";
import { readFirstLessonAction } from "./first-lesson-action";

const CREATED = 201;
const UNAUTHORIZED = 401;

const startSchema = z.object({
  goal: z.object({ id: z.string() }),
  onboardingMissions: sentOnboardingMissionsSchema,
});

const courseStartSchema = coursePathStartInputSchema.extend({
  chapterId: uuidSchema().nullish(),
  courseId: uuidSchema(),
});

/**
 * `opens` is null for a goal already under way, which Today goes on with. `onboardingMissions`
 * names the missions a new goal finished.
 */
export type CourseStartOutcome =
  | {
      goalId: string;
      onboardingMissions: OnboardingMissionsView | null;
      opens: GoalOpens | null;
      status: "started";
    }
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

export async function startCourseAction(
  input: Unchecked<{
    chapterId?: string | null;
    courseId: string;
    language: string;
    level?: OnboardingOwnLevel | null;
    timeZone?: string;
  }>,
): Promise<CourseStartOutcome> {
  const parsed = courseStartSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("startCourseAction", parsed.error);
    return { status: "failed" };
  }

  const { chapterId, courseId, ...start } = parsed.data;

  const response = await postAsLearner({
    body: { ...start, chapterId: chapterId ?? undefined },
    path: `/v1/courses/${encodeURIComponent(courseId)}/goals`,
  });

  if (!response.ok) {
    return toRefusedOutcome(response);
  }

  const started = startSchema.safeParse(response.json).data;

  if (!started) {
    return { status: "failed" };
  }

  const { goal, onboardingMissions } = started;

  if (response.status === CREATED) {
    const { firstLesson, required } = await readFirstLessonAction(goal.id);

    return {
      goalId: goal.id,
      onboardingMissions,
      opens:
        firstLesson?.status === "ready" && required.length === 0
          ? { kind: "lesson", lessonId: firstLesson.id }
          : { kind: "setup" },
      status: "started",
    };
  }

  const existing = await findCoursePathStart(courseId);

  return {
    goalId: goal.id,
    onboardingMissions,
    opens: existing && (existing.inOnboarding || !existing.isActive) ? { kind: "setup" } : null,
    status: "started",
  };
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
      return outcome.opens
        ? getGoalOpensHref({ goalId: outcome.goalId, opens: outcome.opens })
        : "/today";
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
  const courseId = parseFormField(formData, "courseId") ?? "";
  const chapterId = parseFormField(formData, CHAPTER_PARAM) || null;
  const language = parseFormField(formData, LOCALE_FIELD) ?? "";
  const locale = isValidLocale(language) ? language : DEFAULT_LOCALE;

  const outcome = await startCourseAction({ chapterId, courseId, language: locale });

  redirect({
    href: getFormDestination({ locale, outcome, start: { chapterId, courseId } }),
    locale,
  });
}
