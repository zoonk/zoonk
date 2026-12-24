import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import { findPublishedCourseEditions } from "../courses/list-published-course-editions";
import { getExamCalendarDay, getPlanExamDays } from "../exams/_utils/plan-exam-days";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { instrumentIdSchema } from "../library/instruments/play-contract";
import { publishInstrumentCourse } from "../library/instruments/publish-instrument-course";
import { withOnboardingMissions } from "../onboarding-missions/with-onboarding-missions";
import { fromIsoDate, toIsoDate } from "../plans/path/plan-date";
import { getTargetDateBounds } from "../plans/target-date-bounds";
import { getLearnerSession } from "../users/get-session";
import { loadCourseExam } from "./_utils/course-exam";
import { getCourseGoalKind } from "./_utils/course-goal-kind";
import { loadCourseOutline } from "./_utils/course-outline";
import { getCourseGoalIds } from "./_utils/find-course-goal";
import { type CoursePathStartInput, coursePathStartInputSchema } from "./course-start-contract";
import { type CourseStart } from "./course-start-details";
import { type GoalRefusal } from "./create-goals";
import { type GoalDraft, type GoalPathView, type GoalView } from "./goal-contract";
import { resolveCourseStartLanguage } from "./resolve-course-start-language";

type CourseGoalStartResult<View = GoalView> =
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
      instrument: true,
      language: true,
      targetLanguage: true,
      title: true,
      userId: true,
      visibility: true,
    },
    where: {
      OR: [
        { isPublished: true, visibility: "public" },
        // Others are listed as it, so it can start before anyone outlined it.
        { listsCourses: { some: {} }, visibility: "public" },
        { userId, visibility: "private" },
      ],
      id: courseId,
    },
  });
}

/** Code writes an instrument's course, so the learner's own language never waits for a model. */
async function writeInstrumentEdition({
  instrument: id,
  language,
  userId,
}: {
  instrument: string | null;
  language: string;
  userId: string;
}) {
  const instrument = instrumentIdSchema.safeParse(id).data;
  const written = instrument && (await publishInstrumentCourse({ instrument, language }));
  return written ? findStartableCourse({ courseId: written.courseId, userId }) : null;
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

  if (decision.kind === "learnerLanguage" && source.instrument) {
    const edition = await writeInstrumentEdition({
      ...source,
      language: decision.language,
      userId,
    });

    return edition && { course: edition, decision: { edition, kind: "edition" as const } };
  }

  const course = decision.kind === "edition" ? decision.edition : source;
  return { course: { ...course, instrument: source.instrument }, decision };
}

/**
 * Old links still open a course the catalog lists as another, such as an exam's on a language, but
 * starting there starts the listed one. Whoever already studies the opened course keeps it.
 */
async function toListedStart({
  courseId,
  input,
  organizationId,
  userId,
}: {
  courseId: string;
  input: CoursePathStartInput;
  organizationId: string | null;
  userId: string;
}): Promise<{ courseId: string; input: CoursePathStartInput }> {
  const opened = isUuid(courseId)
    ? await prisma.course.findUnique({ select: { listedAsId: true }, where: { id: courseId } })
    : null;

  if (!opened?.listedAsId) {
    return { courseId, input };
  }

  const goals = await getCourseGoalIds(prisma, { organizationId, userId });

  return goals.has(courseId)
    ? { courseId, input }
    : { courseId: opened.listedAsId, input: { ...input, chapterId: undefined } };
}

async function toExistingResult(goalId: string): Promise<CoursePathStartResult> {
  const { getPathOnboarding } = await import("../view-models/onboarding/get-onboarding");
  const result = await getPathOnboarding({ goalId });

  if (result.status !== "ready") {
    return result;
  }

  const { goal, planRevealed } = result.onboarding;
  return { goal, inOnboarding: !planRevealed, status: "existing" };
}

async function findCourseStart(
  courseId: string,
): Promise<{ goalId: string; inOnboarding: boolean; isActive: boolean } | null> {
  const session = await getLearnerSession();

  if (!session || !isUuid(courseId)) {
    return null;
  }

  const goals = await getCourseGoalIds(prisma, {
    organizationId: session.site?.organizationId ?? null,
    userId: session.user.id,
  });

  const goalId = goals.get(courseId);

  if (!goalId) {
    return null;
  }

  const existing = await toExistingResult(goalId);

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
  input: CoursePathStartInput;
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

  const { blueprint } = exam;
  const { today } = getExamCalendarDay({ edition: blueprint.edition, now: new Date() });

  return getPlanExamDays({ blueprint, details: {}, goalDate: null, today }).days[0]?.date ?? null;
}

async function setDefaultExamDate({
  exam,
  goal,
  input,
  userId,
}: {
  exam: Awaited<ReturnType<typeof loadCourseExam>>;
  goal: GoalPathView;
  input: CoursePathStartInput;
  userId: string;
}): Promise<GoalPathView> {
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

  return { ...goal, examDate: day };
}

/**
 * Guests can start one. It counts against the goal limits, and the learner's goal already on the
 * course comes back instead of a second one.
 */
async function startCourse(asked: {
  courseId: string;
  input: CoursePathStartInput;
}): Promise<CoursePathStartResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const { courseId, input } = await toListedStart({
    ...asked,
    organizationId: session.site?.organizationId ?? null,
    userId,
  });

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

  const courseStart: CourseStart = { chapterId };

  const draft = toCourseGoalDraft({ course, decision, examBlueprintId: exam?.blueprint.id, input });

  if (input.targetDate !== undefined && draft.kind !== "exam") {
    return { status: "notExam" };
  }

  const origin = {
    courseStart: {
      audience: course.audience,
      country: course.country,
      courseId,
      details: courseStart,
      instrument: instrumentIdSchema.safeParse(course.instrument).data,
      sourceCourseId: decision.kind === "learnerLanguage" ? courseId : undefined,
    },
  };

  const shared = { goals: [draft], timeZone: input.timeZone };

  const { createPathGoals } = await import("./create-goals");
  const created = await createPathGoals(shared, origin);

  if (created.status === "existing") {
    return toExistingResult(created.goalId);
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

export function findCoursePathStart(courseId: string) {
  return findCourseStart(courseId);
}

export function startCoursePath({
  courseId,
  input,
}: {
  courseId: string;
  input: CoursePathStartInput;
}) {
  const parsed = coursePathStartInputSchema.safeParse(input);

  return withOnboardingMissions({
    done: ["created", "existing"],
    write: (): Promise<CoursePathStartResult> =>
      parsed.success
        ? startCourse({ courseId, input: parsed.data })
        : Promise.resolve({ status: "notFound" }),
  });
}
