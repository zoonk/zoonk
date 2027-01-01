import "server-only";
import { type Filter, type Source, db, jsonAt } from "@zoonk/db";
import {
  findCourseReading,
  selectCompanyPages,
} from "../../../brands/written-courses/company-pages";
import { readLawLessonBrief } from "../../../teams/required/_utils/law-lesson-brief";
import { toPrivateTo } from "../../private-to";
import { listProductPageIds } from "../../products/product-pages";
import { lessonGoalsFilter, loadLessonMaterialPages } from "../../sources/goal-material";
import { toLawPages, toLinkedSourcePages } from "../../sources/law-pages";
import { readLinkedPages } from "../../sources/linked-pages";
import {
  LESSON_MATERIAL_CHARACTERS,
  type MaterialPage,
  type MaterialSource,
  selectSourcePages,
  toSourcePages,
} from "../../sources/material-pages";
import {
  type SourceTopic,
  sourceStructureSchema,
  toSourceTitle,
} from "../../sources/source-contract";

const MAX_LESSON_SOURCES = 6;
const LESSON_SOURCE_CHARACTERS = 6000;
const MIN_SHARED_TERMS = 3;

/** Exam notices describe one exam's syllabus; using them as factual sources would leak that context into shared lessons. */
const FACT_TOPICS = ["guideline", "product", "regulation", "software"] satisfies SourceTopic[];

const SOURCE_SELECT = {
  columns: {
    contentHash: true,
    extractedText: true,
    id: true,
    mimeType: true,
    structure: true,
    title: true,
  },
} as const;

type LessonSourceRow = Pick<Source, keyof (typeof SOURCE_SELECT)["columns"]>;

type FactSource = MaterialSource & { topic: SourceTopic | null };

function toFactSource(source: LessonSourceRow): FactSource[] {
  const topic = sourceStructureSchema.safeParse(source.structure).data?.topic ?? null;

  return source.extractedText
    ? [{ ...source, text: source.extractedText, title: toSourceTitle(source), topic }]
    : [];
}

async function findLinkedLaws(lessonId: string) {
  const links = await db.query.lessonSources.findMany({
    columns: { articles: true, searchTerms: true },
    orderBy: { createdAt: "asc" },
    where: { lessonId, source: { extractedText: { isNotNull: true } } },
    with: { source: { ...SOURCE_SELECT } },
  });

  return links.flatMap((link) => toFactSource(link.source).map((source) => ({ ...link, source })));
}

async function findFactSources({
  goals,
  lessonId,
  productPageIds,
}: {
  goals: ReturnType<typeof lessonGoalsFilter>;
  lessonId: string;
  productPageIds: string[];
}): Promise<FactSource[]> {
  const sources = await db.query.sources.findMany({
    ...SOURCE_SELECT,
    limit: MAX_LESSON_SOURCES,
    orderBy: { fetchedAt: "desc" },
    where: {
      AND: [
        {
          OR: [
            { goalSources: { goal: goals } },
            { steps: { lessonId } },
            { stepSources: { step: { lessonId } } },
            { id: { in: [...productPageIds] } },
          ],
        },
        {
          OR: [
            { structure: { isNull: true } },
            ...FACT_TOPICS.map((topic): Filter<"sources"> => ({
              RAW: (row) => jsonAt(row.structure, ["topic"]).eq(topic),
            })),
          ],
        },
      ],
      NOT: { lessons: { lessonId } },
      extractedText: { isNotNull: true },
      kind: { ne: "upload" },
      // A company's pages come through its Docs, which leave out what it took out.
      organizationId: { isNull: true },
      // A withdrawn edition's steps still point at it; the lesson reads its successor through its link.
      replacedById: { isNull: true },
      visibility: "public",
    },
  });

  return sources.flatMap((source) => toFactSource(source));
}

function toFactPages({ index, source }: { index: number; source: FactSource }): MaterialPage[] {
  return source.topic === "regulation"
    ? toLawPages({ index, source }).map((page) => page.page)
    : toSourcePages({ index, source });
}

function countCharacters(pages: readonly MaterialPage[]): number {
  return pages.reduce((total, page) => total + page.text.length, 0);
}

/** Pages picked apart from the others number their sources from 1, so theirs move past the rest. */
function withOwnRefs({
  after,
  pages,
}: {
  after: number;
  pages: readonly MaterialPage[];
}): MaterialPage[] {
  const sourceIds = [...new Set(pages.map((page) => page.sourceId))];

  return pages.map((page) => ({
    ...page,
    ref: `S${after + sourceIds.indexOf(page.sourceId) + 1}:${page.ref.split(":")[1]}`,
  }));
}

type LessonPlace = {
  chapterId: string | null;
  courseId: string | null;
  lessonId: string;
  query: string;
};

async function loadLessonSourcePages({
  chapterId,
  company,
  courseId,
  lessonId,
  query,
}: LessonPlace & { company: Awaited<ReturnType<typeof findCourseReading>> }): Promise<
  MaterialPage[]
> {
  const productPageIds = courseId ? await listProductPageIds({ courses: { id: courseId } }) : [];

  const [laws, sources, companyPages] = await Promise.all([
    findLinkedLaws(lessonId),
    findFactSources({
      goals: lessonGoalsFilter({ chapterId, courseId, lessonId }),
      lessonId,
      productPageIds,
    }),
    company
      ? selectCompanyPages({ ...company, maxCharacters: LESSON_SOURCE_CHARACTERS, query })
      : [],
  ]);

  const lawPages = readLinkedPages({
    linked: laws.map(({ articles, searchTerms, source }, index) => {
      const isGuideline = source.topic === "guideline";

      return {
        articles,
        isGuideline,
        pages: toLinkedSourcePages({ index, isGuideline, source }),
        terms: searchTerms,
      };
    }),
    query,
  });

  const companySourceIds = new Set(companyPages.map((page) => page.sourceId));

  const pages = sources
    .filter((source) => !companySourceIds.has(source.id))
    .flatMap((source, index) => toFactPages({ index: laws.length + index, source }));

  const productSourceIds = new Set(productPageIds);

  // A product's own pages are about its lessons whatever words they share, often in another language.
  const productPages = selectSourcePages({
    maxCharacters: LESSON_SOURCE_CHARACTERS - countCharacters(companyPages),
    minShared: 0,
    pages: pages.filter((page) => productSourceIds.has(page.sourceId)),
    query,
  });

  const used = countCharacters([...companyPages, ...productPages]);

  const otherPages = selectSourcePages({
    maxCharacters: LESSON_SOURCE_CHARACTERS - used,
    minShared: MIN_SHARED_TERMS,
    pages: pages.filter((page) => !productSourceIds.has(page.sourceId)),
    query,
  });

  return [
    ...lawPages,
    ...withOwnRefs({ after: laws.length + sources.length, pages: companyPages }),
    ...productPages,
    ...otherPages,
  ];
}

/** The company whose own people a lesson is for. Our own on a law is for whoever works anywhere the law is for. */
export function getTeamName({
  course,
  lesson,
}: {
  course: { organization: { name: string } | null } | null | undefined;
  lesson: Parameters<typeof toPrivateTo>[0] & { identityKey: string; language: string };
}): string | undefined {
  return toPrivateTo(lesson).teamId
    ? (readLawLessonBrief(lesson)?.team ?? course?.organization?.name)
    : undefined;
}

/**
 * What a lesson is built from (`material`) or checked against (`sources`), never both. A team's
 * course teaches how its company works, so there the company's pages are the material.
 *
 * Internal workflow bridge: the lesson must come from the workflow planning or writing it.
 */
export async function loadLessonDocuments(
  input: LessonPlace,
): Promise<{ material: MaterialPage[]; sources: MaterialPage[] }> {
  const { courseId, lessonId, query } = input;
  const own = await loadLessonMaterialPages({ lessonId, query });

  if (own.length > 0) {
    return { material: own, sources: [] };
  }

  const company = courseId ? await findCourseReading(courseId) : null;

  const material = company?.uses.includes("team")
    ? await selectCompanyPages({ ...company, maxCharacters: LESSON_MATERIAL_CHARACTERS, query })
    : [];

  return material.length > 0
    ? { material, sources: [] }
    : { material, sources: await loadLessonSourcePages({ ...input, company }) };
}
