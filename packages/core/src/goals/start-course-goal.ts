import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import { findPublishedCourseEditions } from "../courses/list-published-course-editions";
import { getExamCalendarDay, getPlanExamDays } from "../exams/_utils/plan-exam-days";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { DEFAULT_DAILY_MINUTES } from "../plans/daily-minutes";
import { fromIsoDate, toIsoDate } from "../plans/planner/plan-calendar";
import { getTargetDateBounds } from "../plans/target-date-range";
import { getSession } from "../users/get-session";
import { getOnboarding, getPathOnboarding } from "../view-models/onboarding/get-onboarding";
import { hasOnboardingQuestions } from "../view-models/onboarding/onboarding-steps";
import { loadCourseExam } from "./_utils/course-exam";
import { getCourseGoalKind } from "./_utils/course-goal-kind";
import { loadCourseOutline } from "./_utils/course-outline";
import { getCourseGoalIds } from "./_utils/find-course-goal";
import {
  type CourseGoalStartInput,
  type CoursePathStartInput,
  coursePathStartInputSchema,
} from "./course-start-contract";
import { type CourseStart } from "./course-start-details";
import { type GoalRefusal, createGoals, createPathGoals } from "./create-goals";
import { type GoalDraft, type GoalPathView, type GoalView } from "./goal-contract";
import { resolveCourseStartLanguage } from "./resolve-course-start-language";

export type CourseGoalStartResult<View = GoalView> =
  | { goal: View; status: "created" }
  | { goal: View; inOnboarding: boolean; status: "existing" }
  | { refusals: GoalRefusal[]; status: "refused" }
  | { status: "notFound" | "unauthorized" };

export type CoursePathStartResult = CourseGoalStartResult<GoalPathView> | { status: "notExam" };

function findStartableCourse({ courseId, userId }: { courseId: string; userId: string }) {
  return prisma.course.findFirst({
    select: {
      audience: true,
      country: true,
      familyId: true,
      format: true,
      id: true,
      language: true,
      targetLanguage: true,
      title: true,
      userId: true,
      visibility: true,
    },
    where: {
      OR: [
        { isPublished: true, visibility: "public" },
        { userId, visibility: "private" },
      ],
      id: courseId,
    },
  });
}

async function resolveStart({
  courseId,
  language,
  userId,
}: {
  courseId: string;
  language?: string;
  userId: string;
}) {
  const source = isUuid(courseId) ? await findStartableCourse({ courseId, userId }) : null;

  if (!source) {
    return null;
  }

  const editions = source.familyId ? await findPublishedCourseEditions(source.familyId) : [];
  const decision = resolveCourseStartLanguage({ course: { ...source, editions }, language });
  const course = decision.kind === "edition" ? decision.edition : source;
  return { course, decision };
}

async function toExistingResult(
  goalId: string,
  ordered: boolean,
): Promise<CourseGoalStartResult<GoalView | GoalPathView> | { status: "notExam" }>;

async function toExistingResult(
  goalId: string,
  ordered = false,
): Promise<CourseGoalStartResult<GoalView | GoalPathView> | { status: "notExam" }> {
  const result = ordered ? await getPathOnboarding({ goalId }) : await getOnboarding({ goalId });

  if (result.status !== "ready") {
    return result;
  }

  const { goal, steps } = result.onboarding;
  return { goal, inOnboarding: hasOnboardingQuestions(steps), status: "existing" };
}

async function findCourseStart(
  courseId: string,
  ordered: boolean,
): Promise<{ goalId: string; inOnboarding: boolean; isActive: boolean } | null> {
  const session = await getSession();

  if (!session || !isUuid(courseId)) {
    return null;
  }

  const goals = await getCourseGoalIds(prisma, session.user.id);
  const goalId = goals.get(courseId);

  if (!goalId) {
    return null;
  }

  const existing = await toExistingResult(goalId, ordered);

  return existing.status === "existing"
    ? { goalId, inOnboarding: existing.inOnboarding, isActive: existing.goal.isActive }
    : null;
}

function toCourseGoalDraft({
  course,
  decision,
  examBlueprintId,
  input,
}: {
  course: NonNullable<Awaited<ReturnType<typeof resolveStart>>>["course"];
  decision: NonNullable<Awaited<ReturnType<typeof resolveStart>>>["decision"];
  examBlueprintId: string | undefined;
  input: CourseGoalStartInput;
}): GoalDraft {
  const answered = [
    input.targetDate !== undefined && "targetDate",
    input.level !== undefined && "level",
  ].filter(Boolean);

  return {
    details: {
      ...(answered.length > 0 && { answered }),
      ...(input.level && { level: input.level }),
      ...(input.level === null && { placementRequested: true }),
    },
    displayName: course.title,
    examBlueprintId: decision.kind === "learnerLanguage" ? undefined : examBlueprintId,
    kind: getCourseGoalKind(course),
    language: decision.kind === "learnerLanguage" ? decision.language : course.language,
    primaryCourseId: decision.kind === "learnerLanguage" ? undefined : course.id,
    prompt: course.title,
    targetDate: input.targetDate ?? undefined,
    targetLanguage: course.targetLanguage ?? undefined,
    title: course.title,
  };
}

function findDefaultExamDay(exam: Awaited<ReturnType<typeof loadCourseExam>>): string | null {
  if (!exam) {
    return null;
  }

  const { edition } = exam.blueprint;
  const { today } = getExamCalendarDay({ edition, now: new Date() });

  return getPlanExamDays({ details: {}, edition, goalDate: null, today }).days[0]?.date ?? null;
}

async function setDefaultExamDate<View extends GoalView | GoalPathView>({
  exam,
  goal,
  input,
  userId,
}: {
  exam: Awaited<ReturnType<typeof loadCourseExam>>;
  goal: View;
  input: CourseGoalStartInput;
  userId: string;
}): Promise<View> {
  const day =
    goal.examBlueprintId && input.targetDate === undefined ? findDefaultExamDay(exam) : null;

  const timeZone = getAnswerTimeZone({ goal: null, timeZone: input.timeZone });
  const today = toIsoDate(getDateInTimeZone({ date: new Date(), timeZone }));

  if (!day || day > getTargetDateBounds(today).max) {
    return goal;
  }

  const goalId = goal.id;

  await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const [current, plan] = await Promise.all([
      tx.goal.findUniqueOrThrow({ where: { id: goalId } }),
      tx.plan.findUniqueOrThrow({ where: { goalId } }),
    ]);

    const settings = isJsonObject(plan.settings) ? plan.settings : {};
    const targetDate = fromIsoDate(day);

    if (current.targetDate?.getTime() === targetDate.getTime() && settings.noticeDate === day) {
      return unchanged(null);
    }

    await tx.goal.update({ data: { targetDate }, where: { id: goalId } });

    await tx.plan.update({
      data: { settings: { ...settings, noticeDate: day } },
      where: { goalId },
    });
  });

  return { ...goal, ...("examDate" in goal ? { examDate: day } : { targetDate: day }) };
}

/**
 * Guests can start one. It counts against the goal limits, and the learner's goal already on the
 * course comes back instead of a second one.
 */
function startCourse(request: {
  courseId: string;
  input: CourseGoalStartInput;
  ordered: false;
}): Promise<CourseGoalStartResult>;

function startCourse(request: {
  courseId: string;
  input: CoursePathStartInput;
  ordered: true;
}): Promise<CoursePathStartResult>;

async function startCourse({
  courseId,
  input,
  ordered,
}: {
  courseId: string;
  input: CourseGoalStartInput;
  ordered: boolean;
}): Promise<CourseGoalStartResult<GoalView | GoalPathView> | { status: "notExam" }> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const start = await resolveStart({ courseId, language: input.language, userId });

  if (!start) {
    return { status: "notFound" };
  }

  const { course, decision } = start;
  const chapterId = decision.kind === "same" ? (input.chapterId ?? null) : null;

  const [outline, exam] = await Promise.all([
    chapterId ? loadCourseOutline({ courseId: course.id, userId }) : [],
    loadCourseExam(course.id),
  ]);

  if (chapterId && !outline.some((chapter) => chapter.chapterId === chapterId)) {
    return { status: "notFound" };
  }

  const courseStart: CourseStart = { chapterId, dailyMinutes: input.dailyMinutes };

  const draft = toCourseGoalDraft({ course, decision, examBlueprintId: exam?.blueprint.id, input });

  if (ordered && input.targetDate !== undefined && draft.kind !== "exam") {
    return { status: "notExam" };
  }

  const origin = {
    courseStart: {
      audience: course.audience,
      country: course.country,
      courseId,
      details: courseStart,
      sourceCourseId: decision.kind === "learnerLanguage" ? courseId : undefined,
    },
  };

  const shared = { goals: [draft], timeZone: input.timeZone };

  const created = ordered
    ? await createPathGoals(shared, origin)
    : await createGoals(
        {
          ...shared,
          dailyMinutes: input.dailyMinutes ?? DEFAULT_DAILY_MINUTES,
          studyDays: input.studyDays,
          studyTime: input.studyTime,
        },
        origin,
      );

  if (created.status === "existing") {
    return toExistingResult(created.goalId, ordered);
  }

  if (created.status === "refused") {
    return { refusals: created.refused, status: "refused" };
  }

  if (created.status !== "created") {
    return { status: created.status === "unauthorized" ? "unauthorized" : "notFound" };
  }

  const [goal] = created.goals;

  return goal
    ? { goal: await setDefaultExamDate({ exam, goal, input, userId }), status: "created" }
    : { status: "notFound" };
}

export function findCourseGoalStart(courseId: string) {
  return findCourseStart(courseId, false);
}

export function findCoursePathStart(courseId: string) {
  return findCourseStart(courseId, true);
}

export function startCourseGoal(request: {
  courseId: string;
  input: CourseGoalStartInput;
}): Promise<CourseGoalStartResult> {
  return startCourse({ ...request, ordered: false });
}

export function startCoursePath({
  courseId,
  input,
}: {
  courseId: string;
  input: CoursePathStartInput;
}): Promise<CoursePathStartResult> {
  const parsed = coursePathStartInputSchema.safeParse(input);

  return parsed.success
    ? startCourse({ courseId, input: parsed.data, ordered: true })
    : Promise.resolve({ status: "notFound" });
}
