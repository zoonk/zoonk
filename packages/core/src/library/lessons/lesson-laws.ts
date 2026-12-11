import "server-only";
import { type SourceGetPayload, type TransactionClient, prisma } from "@zoonk/db";
import { isChallengeIdentityKey } from "../challenges/challenge-lesson-spec";
import { SOURCED_PLAN_KEY } from "../curriculum/save-lesson-specs";
import { scheduleFreshnessChecks } from "../exams/freshness-checks";
import { isSecondTakeIdentityKey } from "../second-takes/second-take-identity";
import { lockReadEditions } from "../sources/content-review-flags";
import { hasLessonMaterial } from "../sources/goal-material";
import {
  LESSON_LAW_CHARACTERS,
  type LawPage,
  measureLawPages,
  selectLawArticles,
  toLinkedSourcePages,
} from "../sources/law-pages";
import { sourceStructureSchema } from "../sources/source-contract";
import { type SourceLookupKind } from "../sources/source-lookup-identity";
import { toLessonPromptContext } from "./_utils/lesson-prompt-context";

export type LessonLawsPrompt = {
  chapterTitle: string;
  courseTitle: string;
  isPrivate: boolean;
  language: string;
  lessonCanDo?: string;
  lessonDescription: string;
  lessonTitle: string;
  skills: string[];
};

export type LessonLawsInput = { ownerId: string | null; prompt: LessonLawsPrompt };

/**
 * A law or guideline found for the lesson: a law with the articles it named and its search terms, a
 * guideline with its passage terms, each in the document's language.
 */
export type FoundLessonSource = {
  articles: string[];
  kind: SourceLookupKind;
  searchTerms: string[];
  sourceId: string;
};

async function findLessonToCheck(lessonId: string) {
  return prisma.lesson.findUnique({
    include: {
      _count: { select: { sources: true } },
      homeChapter: { include: { homeCourse: { select: { productId: true, title: true } } } },
      skills: {
        include: { skill: { select: { name: true } } },
        orderBy: [{ createdAt: "asc" }, { skillId: "asc" }],
      },
    },
    omit: { heldBackDrafts: true, spec: true, stagedSummary: true, summary: true },
    where: { id: lessonId },
  });
}

type LessonToCheck = NonNullable<Awaited<ReturnType<typeof findLessonToCheck>>>;

function skipsLawResearch(lesson: LessonToCheck): boolean {
  return (
    lesson.targetLanguage !== null ||
    isChallengeIdentityKey(lesson.identityKey) ||
    isSecondTakeIdentityKey(lesson.identityKey) ||
    Boolean(lesson.homeChapter?.homeCourse?.productId)
  );
}

/**
 * Internal workflow bridge: the lesson must come from the workflow holding its claim. Null for a
 * lesson that never reads laws or already has its laws.
 */
export async function loadLessonLawsInput(lessonId: string): Promise<LessonLawsInput | null> {
  const lesson = await findLessonToCheck(lessonId);

  if (!lesson || lesson._count.sources > 0 || skipsLawResearch(lesson)) {
    return null;
  }

  if (await hasLessonMaterial(lessonId)) {
    return null;
  }

  const prompt = toLessonPromptContext(lesson);

  return {
    ownerId: lesson.ownerId,
    prompt: { ...prompt, chapterTitle: prompt.chapterTitle ?? lesson.title },
  };
}

function toLessonQuery(
  prompt: Pick<LessonLawsPrompt, "lessonCanDo" | "lessonDescription" | "lessonTitle" | "skills">,
): string {
  return [prompt.lessonTitle, prompt.lessonDescription, prompt.lessonCanDo, ...prompt.skills]
    .filter(Boolean)
    .join(" ");
}

export const LINKED_SOURCE_SELECT = {
  contentHash: true,
  extractedText: true,
  id: true,
  mimeType: true,
  replacedById: true,
  structure: true,
  title: true,
} as const;

export type LinkedSourceRow = SourceGetPayload<{ select: typeof LINKED_SOURCE_SELECT }>;

function isGuidelineSource(source: Pick<LinkedSourceRow, "structure">): boolean {
  return sourceStructureSchema.safeParse(source.structure).data?.topic === "guideline";
}

function toLinkedPages({ index, source }: { index: number; source: LinkedSourceRow }): LawPage[] {
  return source.extractedText
    ? toLinkedSourcePages({
        index,
        isGuideline: isGuidelineSource(source),
        source: { ...source, text: source.extractedText },
      })
    : [];
}

/** A source replaced by a newer edition while it was looked up is read as its successor. */
export async function findCurrentSources(
  sourceIds: readonly string[],
  db: TransactionClient = prisma,
): Promise<Map<string, LinkedSourceRow>> {
  const sources = await db.source.findMany({
    select: LINKED_SOURCE_SELECT,
    where: { id: { in: [...sourceIds] } },
  });

  const successorIds = sources.flatMap((source) => source.replacedById ?? []);

  const successors =
    successorIds.length > 0
      ? await db.source.findMany({
          select: LINKED_SOURCE_SELECT,
          where: { id: { in: successorIds }, replacedById: null },
        })
      : [];

  return new Map(
    sources.flatMap((source) => {
      const current = source.replacedById
        ? successors.find((successor) => successor.id === source.replacedById)
        : source;

      return current?.extractedText ? [[source.id, current] as const] : [];
    }),
  );
}

/**
 * Internal workflow bridge: the lesson must come from the workflow holding its claim. Picks the
 * articles and passages the lesson reads once, so every model that plans, writes, reviews or fixes
 * it reads the same ones. The sources stay locked until the links are written, so a newer edition
 * replacing one either waits and moves the link or is read here as its successor.
 */
export async function linkLessonSources({
  lessonId,
  prompt,
  sources,
}: {
  lessonId: string;
  prompt: LessonLawsPrompt;
  sources: readonly FoundLessonSource[];
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const sourceIds = sources.map((found) => found.sourceId);
    await lockReadEditions(tx, sourceIds);
    const current = await findCurrentSources(sourceIds, tx);

    const linked = sources.flatMap((found) => {
      const source = current.get(found.sourceId);
      return source ? [{ found, source }] : [];
    });

    const texts = linked.filter(
      ({ source }, index) => linked.findIndex((other) => other.source.id === source.id) === index,
    );

    const articles = selectLawArticles({
      laws: texts.map(({ found, source }, index) => ({
        hints: found.articles,
        isGuideline: found.kind === "guideline",
        pages: toLinkedPages({ index, source }),
        terms: found.searchTerms,
      })),
      query: toLessonQuery(prompt),
    });

    await tx.lessonSource.createMany({
      data: texts.map(({ found, source }, index) => ({
        articles: articles[index] ?? [],
        lessonId,
        searchTerms: found.searchTerms,
        sourceId: source.id,
      })),
      skipDuplicates: true,
    });

    await scheduleFreshnessChecks({
      db: tx,
      targets: texts.map(({ source }) => ({ kind: "source", sourceId: source.id })),
    });
  });
}

/**
 * Internal workflow bridge: a plan saved before plans named provisions only from official text can
 * hold provision numbers from memory, and later writing and review read it. A law lesson's plan is
 * planned again, once, before anything is written from it: from its laws' text when they were
 * found, without provision numbers when not. True when it will be.
 */
export async function replanUnsourcedLesson(lessonId: string): Promise<boolean> {
  const updated = await prisma.$executeRaw`
    UPDATE library_lessons AS lesson
    SET spec_status = 'pending', spec_run_id = NULL, updated_at = CURRENT_TIMESTAMP
    WHERE lesson.id = ${lessonId}::uuid
      AND lesson.spec_status = 'completed'
      AND jsonb_typeof(lesson.spec) = 'object'
      AND NOT (lesson.spec ? ${SOURCED_PLAN_KEY})
      AND NOT EXISTS (SELECT 1 FROM library_steps AS step WHERE step.lesson_id = lesson.id)`;

  return updated > 0;
}

/**
 * Call in the transaction that replaces `previousSourceId` with its newer edition: moves each
 * lesson's link to the new edition, its passages picked again from the terms that picked them, in
 * what the lesson's other links leave of its budget.
 */
export async function moveLessonSourceLinks({
  previousSourceId,
  source,
  tx,
}: {
  previousSourceId: string;
  source: LinkedSourceRow;
  tx: TransactionClient;
}): Promise<string[]> {
  const links = await tx.lessonSource.findMany({
    select: {
      lesson: {
        include: { skills: { include: { skill: { select: { name: true } } } } },
        omit: { heldBackDrafts: true, spec: true, stagedSummary: true, summary: true },
      },
      lessonId: true,
      searchTerms: true,
    },
    where: { sourceId: previousSourceId },
  });

  if (links.length === 0) {
    return [];
  }

  const lessonIds = links.map((link) => link.lessonId);

  const others = await tx.lessonSource.findMany({
    select: { articles: true, lessonId: true, source: { select: LINKED_SOURCE_SELECT } },
    where: { lessonId: { in: lessonIds }, sourceId: { notIn: [previousSourceId, source.id] } },
  });

  const pages = toLinkedPages({ index: 0, source });

  const data = links.map((link) => {
    const used = others
      .filter((other) => other.lessonId === link.lessonId)
      .reduce(
        (total, other) =>
          total +
          measureLawPages({
            labels: other.articles,
            pages: toLinkedPages({ index: 0, source: other.source }),
          }),
        0,
      );

    const [articles = []] = selectLawArticles({
      laws: [{ hints: [], isGuideline: isGuidelineSource(source), pages, terms: link.searchTerms }],
      maxCharacters: Math.max(0, LESSON_LAW_CHARACTERS - used),
      query: toLessonQuery({
        lessonCanDo: link.lesson.canDo ?? undefined,
        lessonDescription: link.lesson.description,
        lessonTitle: link.lesson.title,
        skills: link.lesson.skills.map(({ skill }) => skill.name),
      }),
    });

    return {
      articles,
      lessonId: link.lessonId,
      searchTerms: link.searchTerms,
      sourceId: source.id,
    };
  });

  await tx.lessonSource.deleteMany({ where: { sourceId: previousSourceId } });
  await tx.lessonSource.createMany({ data, skipDuplicates: true });

  return lessonIds;
}
