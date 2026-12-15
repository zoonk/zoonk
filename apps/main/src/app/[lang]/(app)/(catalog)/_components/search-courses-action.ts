"use server";

import { searchCatalog } from "@zoonk/core/catalog/search-catalog";
import { getExamView } from "@zoonk/core/exams/view/get-exam-view";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { normalizeString } from "@zoonk/utils/string";
import { isUuid } from "@zoonk/utils/uuid";

const MIN_DESCRIPTION_QUERY_LENGTH = 5;

function rankCatalogResults<Result extends { title: string }>({
  query,
  results,
}: {
  query: string;
  results: Result[];
}): Result[] {
  const normalizedQuery = normalizeString(query);

  const titleMatches = results.filter((result) =>
    normalizeString(result.title).includes(normalizedQuery),
  );

  if (normalizedQuery.length < MIN_DESCRIPTION_QUERY_LENGTH) {
    return titleMatches;
  }

  const descriptionMatches = results.filter(
    (result) => !normalizeString(result.title).includes(normalizedQuery),
  );

  return [...titleMatches, ...descriptionMatches];
}

/** A chapter whose lessons are still being written has no page yet. */
async function loadPlanNames(goalId: string) {
  const result = await getPathSyllabusView({ goalId });

  if (result.status !== "ready") {
    return { chapters: [], subjects: [] };
  }

  const { goal, subjects } = result.syllabus;

  return {
    chapters: subjects.flatMap((subject) =>
      subject.chapters.flatMap(({ chapterId, title }) =>
        chapterId
          ? [{ chapterId, subject: subject.shortName, title, unit: goal.kind === "language" }]
          : [],
      ),
    ),
    subjects: subjects.map(({ key, name, shortName }) => ({ key, name, shortName })),
  };
}

/** The client localizes mock names before matching; no English query is assumed here. */
async function loadMocks(goalId: string) {
  const result = await getExamView({ goalId });

  if (result.status !== "ready") {
    return [];
  }

  return result.exam.mocks.flatMap(({ blockId, number }) => (blockId ? [{ blockId, number }] : []));
}

export type PalettePlan = Awaited<ReturnType<typeof loadPlanNames>> & {
  mocks: Awaited<ReturnType<typeof loadMocks>>;
};

/** Read once per goal when the palette opens: the palette matches these names itself as the learner types. */
export async function loadPalettePlanAction(goalId: string): Promise<PalettePlan> {
  if (!isUuid(goalId)) {
    return { chapters: [], mocks: [], subjects: [] };
  }

  const [plan, mocks] = await Promise.all([loadPlanNames(goalId), loadMocks(goalId)]);
  return { ...plan, mocks };
}

export async function searchCatalogAction(params: { language: string; query: string }) {
  const catalog = await searchCatalog(params);

  return {
    chapters: rankCatalogResults({ query: params.query, results: catalog.chapters }),
    courses: rankCatalogResults({ query: params.query, results: catalog.courses }),
  };
}

export type CatalogSearchResults = Awaited<ReturnType<typeof searchCatalogAction>>;
