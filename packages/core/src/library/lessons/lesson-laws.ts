import "server-only";
import {
  type Lesson,
  type Source,
  type TransactionClient,
  executeSql,
  prisma,
  related,
  sql,
} from "@zoonk/db";
import { SOURCED_PLAN_KEY } from "../curriculum/save-lesson-specs";
import { scheduleFreshnessChecks } from "../exams/freshness-checks";
import { toPrivateTo } from "../private-to";
import { isSecondTakeIdentityKey } from "../second-takes/second-take-identity";
import { lockReadEditions } from "../sources/content-review-flags";
import { hasLessonMaterial } from "../sources/goal-material";
import { type LawPage, selectLawArticles, toLinkedSourcePages } from "../sources/law-pages";
import { sourceStructureSchema } from "../sources/source-contract";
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

export type LessonLawsInput = Pick<Lesson, "ownerId" | "visibility"> & { prompt: LessonLawsPrompt };

/** `articles` and `searchTerms` are in the document's language; a guideline names no articles. */
export type FoundLessonSource = { articles: string[]; searchTerms: string[]; sourceId: string };

async function findLessonToCheck(lessonId: string) {
  return prisma.orm.public.Lesson.where({ id: lessonId })
    .select(
      "canDo",
      "description",
      "identityKey",
      "language",
      "organizationId",
      "ownerId",
      "targetLanguage",
      "title",
      "visibility",
    )
    .include("homeChapter", (chapter) =>
      chapter
        .select("title")
        .include("homeCourse", (course) => course.select("productId", "title")),
    )
    .include("skills", (tags) =>
      tags
        .orderBy([(tag) => tag.createdAt.asc(), (tag) => tag.skillId.asc()])
        .select("skillId")
        .include("skill", (skill) => skill.select("name")),
    )
    .include("sources", (sources) => sources.count())
    .first();
}

type LessonToCheck = NonNullable<Awaited<ReturnType<typeof findLessonToCheck>>>;

function skipsLawResearch(lesson: LessonToCheck): boolean {
  return (
    lesson.targetLanguage !== null ||
    isSecondTakeIdentityKey(lesson.identityKey) ||
    // What a company wrote is what its team is taught.
    toPrivateTo(lesson).teamId !== null ||
    Boolean(lesson.homeChapter?.homeCourse?.productId)
  );
}

/**
 * Internal workflow bridge: the lesson must come from the workflow holding its claim. Null for a
 * lesson that never reads laws or already has its laws.
 */
export async function loadLessonLawsInput(lessonId: string): Promise<LessonLawsInput | null> {
  const lesson = await findLessonToCheck(lessonId);

  if (!lesson || lesson.sources > 0 || skipsLawResearch(lesson)) {
    return null;
  }

  if (await hasLessonMaterial(lessonId)) {
    return null;
  }

  const prompt = toLessonPromptContext({
    ...lesson,
    skills: lesson.skills.map(({ skill }) => ({ skill: related(skill) })),
  });

  return {
    ownerId: lesson.ownerId,
    prompt: { ...prompt, chapterTitle: prompt.chapterTitle ?? lesson.title },
    visibility: lesson.visibility,
  };
}

function toLessonQuery(
  prompt: Pick<LessonLawsPrompt, "lessonCanDo" | "lessonDescription" | "lessonTitle" | "skills">,
): string {
  return [prompt.lessonTitle, prompt.lessonDescription, prompt.lessonCanDo, ...prompt.skills]
    .filter(Boolean)
    .join(" ");
}

const LINKED_SOURCE_COLUMNS = [
  "contentHash",
  "extractedText",
  "id",
  "mimeType",
  "replacedById",
  "structure",
  "title",
] as const;

export type LinkedSourceRow = Pick<Source, (typeof LINKED_SOURCE_COLUMNS)[number]>;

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
  const sources = await db.orm.public.Source.where((source) => source.id.in([...sourceIds]))
    .select(...LINKED_SOURCE_COLUMNS)
    .all();

  const successorIds = sources.flatMap((source) => source.replacedById ?? []);

  const successors =
    successorIds.length > 0
      ? await db.orm.public.Source.where({ replacedById: null })
          .where((source) => source.id.in(successorIds))
          .select(...LINKED_SOURCE_COLUMNS)
          .all()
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
 * Internal workflow bridge: the lesson must come from the workflow holding its claim. A law's
 * articles are picked once, so every model that plans, writes, reviews or fixes the lesson reads the
 * same ones. A guideline's pages are picked when read, from its stored terms, in the room its laws
 * leave; picking them here only keeps that room for them.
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
  await prisma.transaction(async (tx) => {
    const sourceIds = sources.map((found) => found.sourceId);
    await lockReadEditions(tx, sourceIds, { forWrite: true });
    const current = await findCurrentSources(sourceIds, tx);

    const linked = sources.flatMap((found) => {
      const source = current.get(found.sourceId);
      return source ? [{ found, source }] : [];
    });

    const texts = linked.filter(
      ({ source }, index) => linked.findIndex((other) => other.source.id === source.id) === index,
    );

    const laws = texts.map(({ found, source }, index) => ({
      hints: found.articles,
      isGuideline: isGuidelineSource(source),
      pages: toLinkedPages({ index, source }),
      terms: found.searchTerms,
    }));

    const articles = selectLawArticles({ laws, query: toLessonQuery(prompt) });

    await tx.orm.public.LessonSource.createAndCount(
      texts.map(({ found, source }, index) => ({
        articles: laws[index]?.isGuideline ? [] : (articles[index] ?? []),
        lessonId,
        searchTerms: found.searchTerms,
        sourceId: source.id,
      })),
      { onConflict: "skip" },
    );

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
  const updated = await executeSql(sql`
    UPDATE library_lessons AS lesson
    SET spec_status = 'pending', spec_run_id = NULL, updated_at = CURRENT_TIMESTAMP
    WHERE lesson.id = ${lessonId}::uuid
      AND lesson.spec_status = 'completed'
      AND jsonb_typeof(lesson.spec) = 'object'
      AND NOT (lesson.spec ? ${SOURCED_PLAN_KEY})
      AND NOT EXISTS (SELECT 1 FROM library_steps AS step WHERE step.lesson_id = lesson.id)`);

  return updated > 0;
}
