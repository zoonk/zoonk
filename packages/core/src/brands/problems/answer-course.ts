import "server-only";
import {
  type GenerationStatus,
  type LibraryVisibility,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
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
import { LISTED_COURSE } from "../academy/listed-course";
import { toWrittenTarget } from "./_utils/academy-target";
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
      ? await db.course.findFirst({
          include: {
            courseChapters: { orderBy: [{ level: "asc" }, { position: "asc" }], take: 1 },
          },
          where: {
            // One the company took off its page starts nothing new, by whichever way in.
            OR: [{ academyCourse: null }, { academyCourse: LISTED_COURSE }],
            brandProblems: { some: { id: target.id } },
            model: COMPANY_WRITER,
          },
        })
      : null;

  const [first] = course?.courseChapters ?? [];

  return course && first
    ? { chapterId: first.chapterId, courseId: course.id, isWhole: true, status: "completed" }
    : null;
}

/** One that was written before the company put it on its page already has every lesson. */
async function findPlacedAnswer(
  db: TransactionClient,
  target: AnswerTarget,
): Promise<AnswerCourse | null> {
  const first =
    target.kind === "academy"
      ? await db.courseChapter.findFirst({
          orderBy: [{ level: "asc" }, { position: "asc" }],
          where: { course: { id: target.id, outlineStatus: "completed" } },
        })
      : null;

  return (
    first && {
      chapterId: first.chapterId,
      courseId: first.courseId,
      isWhole: true,
      status: "completed",
    }
  );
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

  const chapter = await db.chapter.findUnique({
    select: { homeCourseId: true, id: true, outlineStatus: true },
    where: { languageIdentity: { identityKey, language: asked.language } },
  });

  return chapter?.homeCourseId
    ? { chapterId: chapter.id, courseId: chapter.homeCourseId, status: chapter.outlineStatus }
    : findPlacedAnswer(db, target);
}

/** The course as it is now, for a read that makes nothing. */
export async function readAnswerCourse(answers: AnswerTarget): Promise<AnswerCourse | null> {
  const target = await toWrittenTarget(answers);
  const asked = await readAsked(target);
  return asked && findAnswerCourse({ asked, db: prisma, target });
}

/** What a company made by hand or a private answer names as its writer is the answer that fills it. */
const NOT_WRITTEN = { model: "none", promptVersion: "none", runId: "none" };

function toWriter({ provenance }: Asked) {
  return toProvenanceData(provenance ?? { ...NOT_WRITTEN, generatedAt: new Date() });
}

function toVisibility(asked: Asked): LibraryVisibility {
  return isPrivateScope(asked) ? "private" : "public";
}

async function createCourse({
  asked,
  target,
  tx,
}: {
  asked: Asked;
  target: AnswerTarget;
  tx: TransactionClient;
}): Promise<string> {
  const { language, need, organizationId, ownerId } = asked;
  const home = ownerId ? { userId: ownerId } : { organizationId };

  const course = await tx.course.create({
    data: {
      ...home,
      ...toWriter(asked),
      id: target.kind === "team" ? target.id : undefined,
      isPublished: false,
      language,
      normalizedTitle: normalizeString(need.title),
      outlineStatus: "pending",
      slug: await getAvailableCourseSlug(tx, { home, language, title: need.title }),
      title: need.title,
      visibility: toVisibility(asked),
    },
  });

  if (target.kind === "problem") {
    await tx.brandProblem.update({ data: { courseId: course.id }, where: { id: target.id } });
  }

  return course.id;
}

/** The empty chapter the answer's lessons go in, with its course unless the page has it already. */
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

  const courseId =
    target.kind === "academy" ? target.id : await createCourse({ asked, target, tx });

  const chapter = await tx.chapter.create({
    data: {
      ...toWriter(asked),
      description: need.summary,
      homeCourseId: courseId,
      identityKey: getChapterKey({ asked, target }),
      language,
      level: ANSWER_LEVEL,
      normalizedTitle: normalizeString(need.title),
      objectives: [],
      organizationId: ownerId ? null : organizationId,
      ownerId,
      slug: toSlug(need.title) || "chapter",
      title: need.title,
      visibility: toVisibility(asked),
    },
  });

  await attachChapterToCourseInTransaction(tx, {
    chapterId: chapter.id,
    courseId,
    level: ANSWER_LEVEL,
    position: 0,
  });

  return { chapterId: chapter.id, courseId, status: chapter.outlineStatus };
}

/**
 * The course that answers a problem, made empty the first time anyone needs it, so a plan can start
 * on it while its lessons are still being named. Null when there's nothing to answer.
 */
export async function ensureAnswerCourse(answers: AnswerTarget): Promise<AnswerCourse | null> {
  const target = await toWrittenTarget(answers);
  const asked = await readAsked(target);

  if (!asked) {
    return null;
  }

  // The lock is the whole company's, so only whoever comes first waits for it.
  const made = await findAnswerCourse({ asked, db: prisma, target });

  if (made) {
    return made;
  }

  return prisma.$transaction(async (tx) => {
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
  const { count } = await prisma.chapter.updateMany({
    data: { outlineRunId: workflowRunId, outlineStatus: "running" },
    where: { id: chapterId, outlineStatus: { not: "completed" } },
  });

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

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.chapter.updateMany({
      data: {
        ...toProvenanceData(provenance),
        description,
        normalizedTitle: normalizeString(title),
        objectives,
        title,
      },
      where: { id: chapterId, outlineRunId: workflowRunId },
    });

    if (count === 0) {
      throw new Error("Another run is writing this answer.");
    }

    // A course on the company's page keeps the line it shows there.
    if (target.kind !== "academy") {
      await tx.course.update({ data: { description }, where: { id: courseId } });
    }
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

/** A run another took over from settles nothing: the course is the other's to finish. */
export async function finishAnswerCourse({
  course: { chapterId, courseId },
  status,
  workflowRunId,
}: {
  course: AnswerCourse;
  status: "completed" | "failed";
  workflowRunId: string;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const held = { id: chapterId, outlineRunId: workflowRunId };

    // The chapter's own save may have completed it already.
    await tx.chapter.updateMany({
      data: { outlineStatus: status },
      where: { ...held, outlineStatus: "running" },
    });

    if ((await tx.chapter.count({ where: held })) > 0) {
      await tx.course.update({ data: { outlineStatus: status }, where: { id: courseId } });
    }
  });

  revalidateCourseContent([
    getCourseCacheTag(courseId),
    getCourseCurriculumCacheTag(courseId),
    ...(await getChapterCacheTags(chapterId)),
  ]);
}
