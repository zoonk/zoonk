import "server-only";
import { type GenerationStatus, type TransactionClient, and, found, prisma } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { normalizeString, toSlug } from "@zoonk/utils/string";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getCourseCacheTag, getCourseCurriculumCacheTag } from "../../cache/tags";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { attachChapterToCourseInTransaction } from "../../library/chapters/attach-course-chapter";
import { getChapterCacheTags } from "../../library/chapters/chapter-cache-tags";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { planOutlineChapter } from "../../library/curriculum/save-outline-chapter";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { getPrivateReaderId, isPrivateScope } from "../../library/private-to";
import { isAnsweredProblem } from "./_utils/answered-problem";
import { type Asked, readAsked } from "./_utils/asked";
import { ANSWER_LEVEL, getAnswerChapterKey } from "./answer-chapter";
import { type AnswerTarget } from "./brand-request-contract";
import { type WrittenAnswer } from "./write-answer";

function getChapterKey({ asked, target }: { asked: Asked; target: AnswerTarget }): string {
  return scopeIdentityKey({ key: getAnswerChapterKey(target), ownerId: getPrivateReaderId(asked) });
}

export type AnswerCourse = {
  chapterId: string;
  courseId: string;
  /** The company wrote it, so all of its chapters are the answer, not one of ours. */
  isWhole?: boolean;
  status: GenerationStatus;
};

async function findWholeAnswer(
  db: TransactionClient,
  target: AnswerTarget,
): Promise<AnswerCourse | null> {
  const course =
    target.kind === "problem"
      ? await db.orm.public.Course.where((row) =>
          and(
            row.brandProblems.some((brandProblem) => brandProblem.id.eq(target.id)),
            row.model.eq(COMPANY_WRITER),
          ),
        )
          .include("courseChapters", (courseChapters) =>
            courseChapters
              .orderBy([
                (courseChapter) => courseChapter.level.asc(),
                (courseChapter) => courseChapter.position.asc(),
              ])
              .limit(1),
          )
          .first()
      : null;

  const [first] = course?.courseChapters ?? [];

  return course && first
    ? { chapterId: first.chapterId, courseId: course.id, isWhole: true, status: "completed" }
    : null;
}

async function findAnswerCourse({
  asked,
  db,
  target,
}: {
  asked: Asked;
  db: TransactionClient;
  target: AnswerTarget;
}): Promise<AnswerCourse | null> {
  const whole = await findWholeAnswer(db, target);

  if (whole) {
    return whole;
  }

  const identityKey = getChapterKey({ asked, target });

  const chapter = await db.orm.public.Chapter.where({ identityKey, language: asked.language })
    .select("homeCourseId", "id", "outlineStatus")
    .first();

  return chapter?.homeCourseId
    ? { chapterId: chapter.id, courseId: chapter.homeCourseId, status: chapter.outlineStatus }
    : null;
}

/** The course as it is now, for a read that makes nothing. */
export async function readAnswerCourse(target: AnswerTarget): Promise<AnswerCourse | null> {
  const asked = await readAsked(target);
  return asked && findAnswerCourse({ asked, db: prisma, target });
}

/** What a company made by hand or a private answer names as its writer is the answer that fills it. */
const NOT_WRITTEN = { model: "none", promptVersion: "none", runId: "none" };

export async function createAnswerCourse({
  asked,
  target,
  tx,
}: {
  asked: Asked;
  target: AnswerTarget;
  tx: TransactionClient;
}): Promise<AnswerCourse> {
  const { language, need, organizationId, ownerId } = asked;
  const visibility = isPrivateScope(asked) ? ("private" as const) : ("public" as const);
  const home = ownerId ? { userId: ownerId } : { organizationId };
  const written = toProvenanceData(asked.provenance ?? { ...NOT_WRITTEN, generatedAt: new Date() });

  const course = await tx.orm.public.Course.create({
    ...home,
    ...written,
    id: target.kind === "team" ? target.id : undefined,
    isPublished: false,
    language,
    normalizedTitle: normalizeString(need.title),
    outlineStatus: "pending",
    slug: await getAvailableCourseSlug(tx, { home, language, title: need.title }),
    title: need.title,
    visibility,
  });

  const chapter = await tx.orm.public.Chapter.create({
    ...written,
    description: need.summary,
    homeCourseId: course.id,
    identityKey: getChapterKey({ asked, target }),
    language,
    level: ANSWER_LEVEL,
    normalizedTitle: normalizeString(need.title),
    objectives: [],
    organizationId: ownerId ? null : organizationId,
    ownerId,
    slug: toSlug(need.title) || "chapter",
    title: need.title,
    visibility,
  });

  await attachChapterToCourseInTransaction(tx, {
    chapterId: chapter.id,
    courseId: course.id,
    level: ANSWER_LEVEL,
    position: 0,
  });

  if (target.kind === "problem") {
    await found(
      tx.orm.public.BrandProblem.where({ id: target.id }).updateAll({ courseId: course.id }),
    );
  }

  return { chapterId: chapter.id, courseId: course.id, status: chapter.outlineStatus };
}

/**
 * The course that answers a problem, made empty the first time anyone needs it, so a plan can start
 * on it while its lessons are still being named. Null when there's nothing to answer.
 */
export async function ensureAnswerCourse(target: AnswerTarget): Promise<AnswerCourse | null> {
  const asked = await readAsked(target);

  if (!asked) {
    return null;
  }

  return prisma.transaction(async (tx) => {
    await lockCourseHome({ homeId: asked.ownerId ?? asked.organizationId, transaction: tx });
    const existing = await findAnswerCourse({ asked, db: tx, target });

    return existing ?? createAnswerCourse({ asked, target, tx });
  });
}

/**
 * The run holding the answer's token is the only one writing it, so what an earlier run left
 * unfinished is taken over. False when the answer is already whole.
 */
export async function claimAnswer({
  chapterId,
  workflowRunId,
}: {
  chapterId: string;
  workflowRunId: string;
}): Promise<boolean> {
  const count = await prisma.orm.public.Chapter.where((row) =>
    and(row.id.eq(chapterId), row.outlineStatus.neq("completed")),
  ).updateAndCount({ outlineRunId: workflowRunId, outlineStatus: "running" });

  return count > 0;
}

/** The chapter's own words, before its lessons are placed: what its plan is titled by. */
export async function planAnswerChapter({
  analytics,
  course: { chapterId, courseId },
  target,
  workflowRunId,
  written: { answer, provenance },
}: {
  analytics?: ContentAnalytics;
  course: AnswerCourse;
  target: AnswerTarget;
  workflowRunId: string;
  written: WrittenAnswer;
}) {
  const asked = await readAsked(target);

  if (!asked) {
    throw new Error("The problem this answer is for is gone.");
  }

  const { description, objectives, title } = answer;

  await prisma.transaction(async (tx) => {
    await found(
      tx.orm.public.Chapter.where({ id: chapterId }).updateAll({
        ...toProvenanceData(provenance),
        description,
        normalizedTitle: normalizeString(title),
        objectives,
        title,
      }),
    );

    await found(tx.orm.public.Course.where({ id: courseId }).updateAll({ description }));
  });

  const { language, need, ownerId, teamId } = asked;
  const scope = { generalGoal: need.title, language, ownerId, targetLanguage: null, teamId };

  return planOutlineChapter({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    chapter: answer,
    courseId,
    goalSkills: [],
    level: ANSWER_LEVEL,
    position: 0,
    provenance,
    scope,
    workflowRunId,
  });
}

export async function finishAnswerCourse({
  course: { chapterId, courseId },
  status,
  workflowRunId,
}: {
  course: AnswerCourse;
  status: "completed" | "failed";
  workflowRunId: string;
}): Promise<void> {
  await prisma.transaction(async (tx) => {
    await found(tx.orm.public.Course.where({ id: courseId }).updateAll({ outlineStatus: status }));

    await tx.orm.public.Chapter.where({
      id: chapterId,
      outlineRunId: workflowRunId,
      outlineStatus: "running",
    }).updateAndCount({ outlineStatus: status });
  });

  revalidateCourseContent([
    getCourseCacheTag(courseId),
    getCourseCurriculumCacheTag(courseId),
    ...(await getChapterCacheTags(chapterId)),
  ]);
}

/** Internal workflow bridge: what a course its company asked for answers. */
export async function findCourseTarget(courseId: string): Promise<AnswerTarget | null> {
  const course = await prisma.orm.public.Course.where({ id: courseId })
    .include("brandProblems", (brandProblems) =>
      brandProblems.where(isAnsweredProblem).limit(1).select("id"),
    )
    .first();

  const [problem] = course?.brandProblems ?? [];

  if (problem) {
    return { id: problem.id, kind: "problem" };
  }

  return course?.visibility === "private" && course.organizationId
    ? { id: courseId, kind: "team" }
    : null;
}

/** Internal: the plan's goal was authorized. The answer a goal's course is, for its run to wait on. */
export async function findGoalAnswer(
  goalId: string,
): Promise<{ course: AnswerCourse; target: AnswerTarget } | null> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .select("brandOpeningId", "brandProblemId", "language", "onboardingDraftId", "organizationId")
    .include("primaryCourse", (primaryCourse) => primaryCourse.select("id", "userId", "visibility"))
    .first();

  const course = goal?.primaryCourse;
  const isTeams = course?.visibility === "private" && course.userId === null;

  const targets: (AnswerTarget | null)[] = [
    isTeams ? { id: course.id, kind: "team" } : null,
    goal?.brandOpeningId
      ? { id: goal.brandOpeningId, kind: "opening", language: goal.language }
      : null,
    goal?.brandProblemId ? { id: goal.brandProblemId, kind: "problem" } : null,
    goal?.organizationId && goal.onboardingDraftId
      ? { id: goal.onboardingDraftId, kind: "request" }
      : null,
  ];

  const target = targets.find((item) => item !== null);
  const answer = target && (await readAnswerCourse(target));

  return answer ? { course: answer, target } : null;
}
