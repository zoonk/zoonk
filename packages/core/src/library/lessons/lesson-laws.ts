import "server-only";
import { type Lesson, type Source, type TransactionClient, asc, db, sql, tables } from "@zoonk/db";
import { getLanguageCountry } from "@zoonk/utils/countries";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { loadCompanySources } from "../../brands/written-courses/_utils/company-sources";
import { findCourseReading } from "../../brands/written-courses/company-pages";
import { readLawLessonBrief } from "../../teams/required/_utils/law-lesson-brief";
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
  /** Where a company's people work. Null for a lesson of the library. */
  country?: string | null;
  courseTitle: string;
  isPrivate: boolean;
  language: string;
  lessonCanDo?: string;
  lessonDescription: string;
  lessonTitle: string;
  skills: string[];
};

export type LessonLawsInput = Pick<Lesson, "ownerId" | "visibility"> & { prompt: LessonLawsPrompt };

/** `articles` are labels of the law's articles, and empty for a guideline. */
export type FoundLessonSource = { articles: string[]; searchTerms: string[]; sourceId: string };

async function findLessonToCheck(lessonId: string) {
  return db.query.lessons.findFirst({
    columns: { heldBackDrafts: false, spec: false, stagedSummary: false, summary: false },
    where: { id: lessonId },
    with: {
      homeChapter: {
        with: { homeCourse: { columns: { country: true, productId: true, title: true } } },
      },
      skills: {
        orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
        with: { skill: { columns: { name: true } } },
      },
      sources: { columns: { sourceId: true } },
    },
  });
}

type LessonToCheck = NonNullable<Awaited<ReturnType<typeof findLessonToCheck>>>;

function skipsLawResearch(lesson: LessonToCheck): boolean {
  return (
    lesson.targetLanguage !== null ||
    isSecondTakeIdentityKey(lesson.identityKey) ||
    // Its unit already looked for the official documents its lessons need.
    lesson.stage !== null ||
    // Its law's card says which texts it stands on, in their own words.
    readLawLessonBrief(lesson) !== null ||
    Boolean(lesson.homeChapter?.homeCourse?.productId)
  );
}

/**
 * What a company wrote is what its team is taught. A course for Teams that no document was picked for has nothing of
 * the company's, so it reads official texts as the library does, never a model's memory.
 */
async function isTaughtFromCompany(lesson: LessonToCheck): Promise<boolean> {
  if (toPrivateTo(lesson).teamId === null) {
    return false;
  }

  const reading = lesson.homeChapter?.homeCourseId
    ? await findCourseReading(lesson.homeChapter.homeCourseId)
    : null;

  const documents = reading?.pickedOnly ? await loadCompanySources(reading) : null;
  return documents === null || documents.length > 0;
}

/**
 * Internal workflow bridge: the lesson must come from the workflow holding its claim. Null for a
 * lesson that never reads laws or already has its laws.
 */
export async function loadLessonLawsInput(lessonId: string): Promise<LessonLawsInput | null> {
  const lesson = await findLessonToCheck(lessonId);

  if (!lesson || lesson.sources.length > 0 || skipsLawResearch(lesson)) {
    return null;
  }

  if ((await hasLessonMaterial(lessonId)) || (await isTaughtFromCompany(lesson))) {
    return null;
  }

  const prompt = toLessonPromptContext(lesson);

  return {
    ownerId: lesson.ownerId,
    prompt: {
      ...prompt,
      chapterTitle: prompt.chapterTitle ?? lesson.title,
      country:
        toPrivateTo(lesson).teamId === null
          ? null
          : (lesson.homeChapter?.homeCourse?.country ?? getLanguageCountry(lesson.language)),
    },
    visibility: lesson.visibility,
  };
}

export function toLessonQuery(
  prompt: Pick<LessonLawsPrompt, "lessonCanDo" | "lessonDescription" | "lessonTitle" | "skills">,
): string {
  return [prompt.lessonTitle, prompt.lessonDescription, prompt.lessonCanDo, ...prompt.skills]
    .filter(Boolean)
    .join(" ");
}

const LINKED_SOURCE_SELECT = {
  columns: {
    contentHash: true,
    extractedText: true,
    id: true,
    mimeType: true,
    replacedById: true,
    structure: true,
    title: true,
  },
} as const;

export type LinkedSourceRow = Pick<Source, keyof (typeof LINKED_SOURCE_SELECT)["columns"]>;

export function isGuidelineSource(source: Pick<LinkedSourceRow, "structure">): boolean {
  return sourceStructureSchema.safeParse(source.structure).data?.topic === "guideline";
}

export function toLinkedPages({
  index,
  source,
}: {
  index: number;
  source: LinkedSourceRow;
}): LawPage[] {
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
  client: TransactionClient = db,
): Promise<Map<string, LinkedSourceRow>> {
  const sources = await client.query.sources.findMany({
    ...LINKED_SOURCE_SELECT,
    where: { id: { in: [...sourceIds] } },
  });

  const successorIds = sources.flatMap((source) => source.replacedById ?? []);

  const successors =
    successorIds.length > 0
      ? await client.query.sources.findMany({
          ...LINKED_SOURCE_SELECT,
          where: { id: { in: [...successorIds] }, replacedById: { isNull: true } },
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
  await db.transaction(async (tx) => {
    const sourceIds = sources.map((found) => found.sourceId);
    await lockReadEditions(tx, sourceIds, { forWrite: true });
    const current = await findCurrentSources(sourceIds, tx);

    const linked = sources.flatMap((found) => {
      const source = current.get(found.sourceId);
      return source ? [{ found, source }] : [];
    });

    const texts = uniqueBy(linked, ({ source }) => source.id);

    const laws = texts.map(({ found, source }, index) => ({
      isGuideline: isGuidelineSource(source),
      pages: toLinkedPages({ index, source }),
      picked: found.articles,
      terms: found.searchTerms,
    }));

    const articles = selectLawArticles({ laws, query: toLessonQuery(prompt) });

    if (texts.length > 0) {
      await tx
        .insert(tables.lessonSources)
        .values(
          texts.map(({ found, source }, index) => ({
            articles: laws[index]?.isGuideline ? [] : (articles[index] ?? []),
            lessonId,
            searchTerms: found.searchTerms,
            sourceId: source.id,
          })),
        )
        .onConflictDoNothing();
    }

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
  const { rowCount } = await db.execute<never>(sql`
    UPDATE library_lessons AS lesson
    SET spec_status = 'pending', spec_run_id = NULL, updated_at = CURRENT_TIMESTAMP
    WHERE lesson.id = ${lessonId}::uuid
      AND lesson.spec_status = 'completed'
      AND jsonb_typeof(lesson.spec) = 'object'
      AND NOT (lesson.spec ? ${SOURCED_PLAN_KEY})
      AND NOT EXISTS (SELECT 1 FROM library_steps AS step WHERE step.lesson_id = lesson.id)`);

  return Boolean(rowCount);
}
