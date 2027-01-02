"use server";

import { searchBrandsAndProducts } from "@zoonk/core/brands/directory/list-brands";
import { searchCatalog } from "@zoonk/core/catalog/search-catalog";
import { getExamView } from "@zoonk/core/exams/view/get-exam-view";
import { searchPeople } from "@zoonk/core/people/public/list-people";
import { withoutHidden } from "@zoonk/core/people/safety/hidden-people";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { normalizeForSearch } from "@zoonk/utils/string";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";

const MIN_DESCRIPTION_QUERY_LENGTH = 5;

/** Of each: enough to find the one someone means, above the courses that match the same words. */
const PEOPLE_RESULTS = 4;
const BRAND_RESULTS = 3;

/** Courses come ranked, and match titles the catalog lists under another course's. */
function rankChapters<Result extends { title: string }>({
  query,
  results,
}: {
  query: string;
  results: Result[];
}): Result[] {
  const normalizedQuery = normalizeForSearch(query);

  const titleMatches = results.filter((result) =>
    normalizeForSearch(result.title).includes(normalizedQuery),
  );

  if (normalizedQuery.length < MIN_DESCRIPTION_QUERY_LENGTH) {
    return titleMatches;
  }

  const descriptionMatches = results.filter(
    (result) => !normalizeForSearch(result.title).includes(normalizedQuery),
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
export async function loadPalettePlanAction(goalId: Unchecked<string>): Promise<PalettePlan> {
  if (!isUuid(goalId)) {
    return { chapters: [], mocks: [], subjects: [] };
  }

  const [plan, mocks] = await Promise.all([loadPlanNames(goalId), loadMocks(goalId)]);
  return { ...plan, mocks };
}

const searchSchema = z.object({ language: z.string(), query: z.string() });

export async function searchCatalogAction(params: Unchecked<{ language: string; query: string }>) {
  const parsed = searchSchema.safeParse(params);

  if (!parsed.success) {
    return { brands: [], chapters: [], courses: [], people: [], products: [] };
  }

  const { query } = parsed.data;

  const [catalog, { brands, products }, people] = await Promise.all([
    searchCatalog(parsed.data),
    searchBrandsAndProducts({ ...parsed.data, limit: BRAND_RESULTS }),
    searchPeople({ limit: PEOPLE_RESULTS, query }).then(withoutHidden),
  ]);

  return {
    brands: brands.map(({ id, name, slug }) => ({ id, name, slug })),
    chapters: rankChapters({ query, results: catalog.chapters }),
    courses: catalog.courses,
    people: people.map(({ name, now, username }) => ({ job: now?.title ?? null, name, username })),
    products: products.map(({ brand, id, name, slug }) => ({
      brandName: brand.name,
      brandSlug: brand.slug,
      id,
      name,
      slug,
    })),
  };
}

export type CatalogSearchResults = Awaited<ReturnType<typeof searchCatalogAction>>;
