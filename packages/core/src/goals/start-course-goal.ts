import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { findPublishedCourseEditions } from "../courses/list-published-course-editions";
import { findListedAsId } from "../courses/listed-course";
import { type ExamWithEntries } from "../library/exams/load-exam-entries";
import { instrumentIdSchema } from "../library/instruments/play-contract";
import { publishInstrumentCourse } from "../library/instruments/publish-instrument-course";
import { withOnboardingMissions } from "../onboarding-missions/with-onboarding-missions";
import { getLearnerSession } from "../users/get-session";
import {
  findNamedEntry,
  findOnlyEntry,
  loadCourseExam,
  translateEntry,
} from "./_utils/course-exam";
import { type ResolvedStart, toCourseGoalDraft, toExamGoalDraft } from "./_utils/course-goal-draft";
import { loadCourseOutline } from "./_utils/course-outline";
import { type CourseGoalOrigin, type ExamPageOrigin } from "./_utils/create-goal-records";
import { setDefaultExamDate } from "./_utils/default-exam-date";
import { getCourseGoalIds } from "./_utils/find-course-goal";
import { findExamGoal } from "./_utils/find-exam-goal";
import { findStartableCourse } from "./_utils/startable-course";
import { type CoursePathStartInput, coursePathStartInputSchema } from "./course-start-contract";
import { type CourseStart } from "./course-start-details";
import { type GoalRefusal } from "./create-goals";
import { type GoalDraft, type GoalView } from "./goal-contract";
import { resolveCourseStartLanguage } from "./resolve-course-start-language";

export type CoursePathStartResult =
  | { goal: GoalView; status: "created" }
  | { goal: GoalView; inOnboarding: boolean; status: "existing" }
  | { refusals: GoalRefusal[]; status: "refused" }
  | { status: "notExam" | "notFound" | "unauthorized" };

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
  const listedAsId = isUuid(courseId) ? await findListedAsId(courseId) : null;

  if (!listedAsId) {
    return { courseId, input };
  }

  const goals = await getCourseGoalIds(db, { organizationId, userId });

  return {
    courseId: goals.has(courseId) ? courseId : listedAsId,
    input: { ...input, chapterId: undefined },
  };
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

/**
 * The exam page's job, phase or paper by that name, or by its name in `language`; null when it has
 * none, so the app asks which.
 */
export async function findStartJob({
  courseId,
  job,
  language,
}: {
  courseId: string;
  job: string | null;
  language?: string;
}): Promise<string | null> {
  const exam = job && isUuid(courseId) ? await loadCourseExam(courseId) : null;

  const entry = exam && findNamedEntry({ exam, job });

  const named =
    entry && language ? await translateEntry({ entry, examId: exam.id, language }) : entry;

  return named?.name ?? null;
}

/** The goal a start from the course's page opens: on an exam's, the one for the `job` its button names. */
export async function findCoursePathStart(
  courseId: string,
  job?: string | null,
): Promise<{ goalId: string; inOnboarding: boolean; isActive: boolean } | null> {
  const session = await getLearnerSession();

  if (!session || !isUuid(courseId)) {
    return null;
  }

  const learner = { organizationId: session.site?.organizationId ?? null, userId: session.user.id };

  const exam = job ? await loadCourseExam(courseId) : null;

  const goalId = exam
    ? await findExamGoal(db, { ...learner, entry: findNamedEntry({ exam, job }), examId: exam.id })
    : (await getCourseGoalIds(db, learner)).get(courseId);

  if (!goalId) {
    return null;
  }

  const existing = await toExistingResult(goalId);

  return existing.status === "existing"
    ? { goalId, inOnboarding: existing.inOnboarding, isActive: existing.goal.isActive }
    : null;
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
  const organizationId = session.site?.organizationId ?? null;
  const { courseId, input } = await toListedStart({ ...asked, organizationId, userId });

  // A company's page starts the course it shows, as the company wrote it.
  const language = organizationId ? undefined : input.language;
  const start = await resolveStart({ courseId, language, userId });

  if (!start) {
    return { status: "notFound" };
  }

  const { course, decision } = start;
  const exam = await loadCourseExam(course.id);

  if (exam) {
    return startExam({ ...start, courseId, exam, input, userId });
  }

  if (input.targetDate !== undefined) {
    return { status: "notExam" };
  }

  const chapterId = decision.kind === "same" ? (input.chapterId ?? null) : null;

  const outline = chapterId ? await loadCourseOutline({ courseId: course.id, userId }) : [];

  if (chapterId && !outline.some((chapter) => chapter.chapterId === chapterId)) {
    return { status: "notFound" };
  }

  const courseStart: CourseStart = { chapterId };

  const draft = toCourseGoalDraft({ course, decision, input });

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

  return createStartedGoal({ draft, input, origin });
}

async function createStartedGoal({
  draft,
  input,
  origin,
}: {
  draft: GoalDraft;
  input: CoursePathStartInput;
  origin: { courseStart: CourseGoalOrigin } | { examPage: ExamPageOrigin };
}): Promise<CoursePathStartResult> {
  const { createPathGoals } = await import("./create-goals");
  const created = await createPathGoals({ goals: [draft], timeZone: input.timeZone }, origin);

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

  return goal ? { goal, status: "created" } : { status: "notFound" };
}

async function startExam({
  courseId,
  exam,
  input,
  userId,
  ...start
}: ResolvedStart & {
  /** The page the job was tapped on, which names it in its own language. */
  courseId: string;
  exam: ExamWithEntries;
  input: CoursePathStartInput;
  userId: string;
}): Promise<CoursePathStartResult> {
  const { course, decision } = start;
  const source = (decision.kind === "edition" && (await loadCourseExam(courseId))) || exam;
  const found = findNamedEntry({ exam: source, job: input.job });
  const language = decision.kind === "learnerLanguage" ? decision.language : course.language;

  const named =
    found && decision.kind !== "same"
      ? await translateEntry({ entry: found, examId: source.id, language })
      : found;

  const entry = named ?? findOnlyEntry(exam);

  const started = await createStartedGoal({
    draft: toExamGoalDraft({ ...start, entry, exam, input }),
    input,
    origin: { examPage: { entry: named, examId: exam.id } },
  });

  if (started.status !== "created") {
    return started;
  }

  const reading = entry?.reading ?? null;
  const goal = await setDefaultExamDate({ goal: started.goal, input, reading, userId });
  return { ...started, goal };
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
