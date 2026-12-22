import "server-only";
import {
  type AnswerBrandProblemParams,
  answerBrandProblem,
} from "@zoonk/ai/tasks/brands/answer-brand-problem";
import { type BrandAnswer } from "@zoonk/ai/tasks/brands/brand-answer-rules";
import { type GenerationStatus, type TransactionClient, prisma } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { normalizeString, toSlug } from "@zoonk/utils/string";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getCourseCacheTag, getCourseCurriculumCacheTag } from "../../cache/tags";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { type LibraryProvenance, toProvenanceData } from "../../library/_utils/library-rows";
import { attachChapterToCourseInTransaction } from "../../library/chapters/attach-course-chapter";
import { getChapterCacheTags } from "../../library/chapters/chapter-cache-tags";
import { type CurriculumScope, getScopeModel } from "../../library/curriculum/curriculum-scope";
import { planOutlineChapter } from "../../library/curriculum/save-outline-chapter";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { type Asked, readAsked } from "./_utils/asked";
import { ANSWER_LEVEL, getAnswerChapterKey } from "./answer-chapter";
import { type AnswerTarget } from "./brand-request-contract";
import { loadAnswerPages } from "./company-pages";

function getChapterKey({ asked, target }: { asked: Asked; target: AnswerTarget }): string {
  return scopeIdentityKey({ key: getAnswerChapterKey(target), ownerId: asked.ownerId });
}

export type AnswerCourse = { chapterId: string; courseId: string; status: GenerationStatus };

async function findAnswerCourse({
  asked,
  db,
  target,
}: {
  asked: Asked;
  db: TransactionClient;
  target: AnswerTarget;
}): Promise<AnswerCourse | null> {
  const identityKey = getChapterKey({ asked, target });

  const chapter = await db.chapter.findUnique({
    select: { homeCourseId: true, id: true, outlineStatus: true },
    where: { languageIdentity: { identityKey, language: asked.language } },
  });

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

async function createAnswerCourse({
  asked,
  target,
  tx,
}: {
  asked: Asked;
  target: AnswerTarget;
  tx: TransactionClient;
}): Promise<AnswerCourse> {
  const { language, need, organizationId, ownerId } = asked;
  const visibility = ownerId ? ("private" as const) : ("public" as const);
  const home = ownerId ? { userId: ownerId } : { organizationId };
  const written = toProvenanceData(asked.provenance ?? { ...NOT_WRITTEN, generatedAt: new Date() });

  const course = await tx.course.create({
    data: {
      ...home,
      ...written,
      isPublished: false,
      language,
      normalizedTitle: normalizeString(need.title),
      outlineStatus: "pending",
      slug: await getAvailableCourseSlug(tx, { home, language, title: need.title }),
      title: need.title,
      visibility,
    },
  });

  const chapter = await tx.chapter.create({
    data: {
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
    },
  });

  await attachChapterToCourseInTransaction(tx, {
    chapterId: chapter.id,
    courseId: course.id,
    level: ANSWER_LEVEL,
    position: 0,
  });

  if (target.kind === "problem") {
    await tx.brandProblem.update({ data: { courseId: course.id }, where: { id: target.id } });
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

  return prisma.$transaction(async (tx) => {
    await lockCourseHome({ homeId: asked.ownerId ?? asked.organizationId, transaction: tx });
    const existing = await findAnswerCourse({ asked, db: tx, target });

    return existing ?? createAnswerCourse({ asked, target, tx });
  });
}

/**
 * Everything the answer's writer reads: the need in general words and what the company publishes,
 * never the words, name, file or numbers of whoever brought it.
 */
async function loadAnswerPrompt(
  target: AnswerTarget,
): Promise<Pick<
  AnswerBrandProblemParams,
  "company" | "language" | "pages" | "problem" | "products"
> | null> {
  const asked = await readAsked(target);

  if (!asked) {
    return null;
  }

  const productIds = asked.products.map((product) => product.productId);

  const [organization, products] = await Promise.all([
    prisma.organization.findUniqueOrThrow({
      select: { name: true },
      where: { id: asked.organizationId },
    }),
    prisma.product.findMany({
      select: { id: true, name: true },
      where: { archivedAt: null, id: { in: productIds } },
    }),
  ]);

  const names = new Map(products.map(({ id, name }) => [id, name]));

  const helping = asked.products.flatMap(({ line, productId }) => {
    const name = names.get(productId);
    return name ? [{ line, name }] : [];
  });

  return {
    company: organization.name,
    language: asked.language,
    pages: await loadAnswerPages({
      organizationId: asked.organizationId,
      productIds,
      query: [
        asked.need.title,
        asked.need.summary,
        ...helping.map(({ line, name }) => `${name} ${line}`),
      ].join(" "),
    }),
    problem: asked.need,
    products: helping,
  };
}

type AnswerScope = Pick<CurriculumScope, "ownerId">;

export type WrittenAnswer = { answer: BrandAnswer; provenance: LibraryProvenance };

export async function writeAnswer({
  analytics,
  target,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  target: AnswerTarget;
  workflowRunId: string;
}): Promise<WrittenAnswer | null> {
  const prompt = await loadAnswerPrompt(target);
  const asked = await readAsked(target);

  if (!prompt || !asked) {
    return null;
  }

  const scope: AnswerScope = { ownerId: asked.ownerId };

  const { data, provenance } = await answerBrandProblem({
    ...prompt,
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    model: getScopeModel(scope),
  });

  return { answer: data, provenance };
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

  await prisma.$transaction([
    prisma.chapter.update({
      data: {
        ...toProvenanceData(provenance),
        description,
        normalizedTitle: normalizeString(title),
        objectives,
        title,
      },
      where: { id: chapterId },
    }),
    prisma.course.update({ data: { description }, where: { id: courseId } }),
  ]);

  const { language, need, ownerId } = asked;
  const scope = { generalGoal: need.title, language, ownerId, targetLanguage: null };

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
  await prisma.$transaction([
    prisma.course.update({ data: { outlineStatus: status }, where: { id: courseId } }),
    prisma.chapter.updateMany({
      data: { outlineStatus: status },
      where: { id: chapterId, outlineRunId: workflowRunId, outlineStatus: "running" },
    }),
  ]);

  revalidateCourseContent([
    getCourseCacheTag(courseId),
    getCourseCurriculumCacheTag(courseId),
    ...(await getChapterCacheTags(chapterId)),
  ]);
}

/** Internal: the plan's goal was authorized. The answer a goal's course is, for its run to wait on. */
export async function findGoalAnswer(
  goalId: string,
): Promise<{ course: AnswerCourse; target: AnswerTarget } | null> {
  const goal = await prisma.goal.findUnique({
    select: { brandProblemId: true, onboardingDraftId: true, organizationId: true },
    where: { id: goalId },
  });

  const targets: (AnswerTarget | null)[] = [
    goal?.brandProblemId ? { id: goal.brandProblemId, kind: "problem" } : null,
    goal?.organizationId && goal.onboardingDraftId
      ? { id: goal.onboardingDraftId, kind: "request" }
      : null,
  ];

  const target = targets.find((item) => item !== null);
  const course = target && (await readAnswerCourse(target));

  return course ? { course, target } : null;
}
