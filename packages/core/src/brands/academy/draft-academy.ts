import "server-only";
import { checkAcademyLines } from "@zoonk/ai/tasks/brands/check-academy-lines";
import { writeBrandAcademy } from "@zoonk/ai/tasks/brands/write-brand-academy";
import { asc, db, foundRow } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { type LibraryProvenance } from "../../library/_utils/library-rows";
import { isTrueLine } from "../pages/brand-page-claims";
import { sitePageTags } from "../sites/get-site";
import { formatAcademySources, gatherAcademyMaterial } from "./academy-material";
import { type ClaimedAcademy, keepAcademyClaims, keepCheckedCourses } from "./keep-academy-claims";
import { type AcademyWork } from "./owe-academy";
import { type AcademyGroup, type SavedCourse, openAcademy, saveAcademyGroup } from "./save-academy";

type Run = { organizationId: string; runId: string };

/** What the page has already, so nothing is written twice. A hidden course counts too. */
async function listWritten(organizationId: string): Promise<string[]> {
  const courses = await db.query.academyCourses.findMany({
    columns: {},
    orderBy: { position: "asc" },
    where: {
      course: { archivedAt: { isNull: true }, organizationId },
      originalId: { isNull: true },
    },
    with: { course: { columns: { title: true } } },
  });

  return courses.map(({ course }) => course.title);
}

async function loadProducts({ language, productIds }: AcademyWork) {
  const products = await db.query.products.findMany({
    columns: { description: true, id: true, name: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { archivedAt: { isNull: true }, id: { in: [...productIds] } },
    with: { words: { columns: { line: true }, where: { language } } },
  });

  return products.map(({ description, id, name, words: [words] }) => ({
    id,
    line: words?.line ?? description,
    name,
  }));
}

export type DraftedAcademy = {
  academy: Pick<ClaimedAcademy, "example" | "howTo" | "ideas" | "promise">;
  products: { id: string; line: string; name: string }[];
  provenance: LibraryProvenance;
  questionIds: string[];
};

/**
 * Internal workflow bridge. One call writes every course these products are owed, so no two groups
 * repeat one. Null when there's nothing to write from.
 */
export async function draftAcademy({
  organizationId,
  runId,
  work,
}: Run & { work: AcademyWork }): Promise<DraftedAcademy | null> {
  const { language } = work;

  const [{ domain, name }, material, products, courses] = await Promise.all([
    db.query.organizations
      .findFirst({ columns: { domain: true, name: true }, where: { id: organizationId } })
      .then(foundRow),
    gatherAcademyMaterial(organizationId),
    loadProducts(work),
    listWritten(organizationId),
  ]);

  const { questions, sources } = material;

  if (products.length === 0 || sources.length === 0) {
    return null;
  }

  const pages = formatAcademySources(sources);

  const { data, provenance } = await writeBrandAcademy({
    analytics: { traceId: runId },
    courses,
    domain: domain ?? name,
    language,
    pages,
    products: products.map(({ line, name: product }) => ({ line, name: product })),
    questions: questions.map(({ title }) => title),
  });

  const { example, howTo, ideas, promise } = keepAcademyClaims({ academy: data, sources });

  return {
    academy: {
      example: isTrueLine({ line: example, pages }) ? example : "",
      howTo,
      ideas,
      promise: isTrueLine({ line: promise, pages }) ? promise : "",
    },
    products,
    provenance,
    questionIds: questions.map(({ id }) => id),
  };
}

/** Internal workflow bridge: the page's line, and a place for each group. */
export async function placeAcademy({
  draft,
  language,
  organizationId,
}: {
  draft: DraftedAcademy;
  language: string;
  organizationId: string;
}): Promise<AcademyGroup[]> {
  const groups = await db.transaction((tx) =>
    openAcademy(tx, {
      academy: draft.academy,
      language,
      organizationId,
      products: new Map(draft.products.map(({ id, name }) => [name, id])),
    }),
  );

  revalidateCourseContent(sitePageTags(organizationId));
  return groups;
}

/** Internal workflow bridge. Someone from another model family reads each line before a visitor does. */
export async function checkAcademyGroup({
  draft: { products },
  group,
  organizationId,
  runId,
}: Run & { draft: DraftedAcademy; group: AcademyGroup }): Promise<AcademyGroup> {
  const { name } = foundRow(
    await db.query.organizations.findFirst({
      columns: { name: true },
      where: { id: organizationId },
    }),
  );

  const { courses } = group;

  const { data } = await checkAcademyLines({
    analytics: { traceId: runId },
    company: [name, ...products.map((product) => `- ${product.name}: ${product.line}`)].join("\n"),
    courses: courses.map(({ lessons, line, title }) => ({
      lessons: lessons.map((lesson) => lesson.title),
      line,
      title,
    })),
  });

  return { ...group, courses: keepCheckedCourses({ courses, verdicts: data.courses }) };
}

/** Internal workflow bridge. The group is on the page once this returns, for the ones that need a picture. */
export async function publishAcademyGroup({
  draft: { products, provenance, questionIds },
  group,
  language,
  organizationId,
}: {
  draft: DraftedAcademy;
  group: AcademyGroup;
  language: string;
  organizationId: string;
}): Promise<SavedCourse[]> {
  const saved = await db.transaction((tx) =>
    saveAcademyGroup(tx, {
      group,
      language,
      organizationId,
      products: new Map(products.map(({ id, name }) => [name, id])),
      provenance,
      questionIds,
    }),
  );

  revalidateCourseContent(sitePageTags(organizationId));
  return saved;
}
