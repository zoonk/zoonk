import "server-only";
import {
  type AcademyLine,
  translateAcademy as translateLines,
} from "@zoonk/ai/tasks/brands/translate-academy";
import { type TransactionClient, asc, db, foundRow, matching, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { normalizeString } from "@zoonk/utils/string";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { type LibraryProvenance, toProvenanceData } from "../../library/_utils/library-rows";
import { sitePageTags } from "../sites/get-site";
import { type AcademyPlan, academyPlanSchema } from "./academy-plan";
import { type AcademyWork } from "./owe-academy";

type Place = { language: string; organizationId: string };

/** The courses these products have that this language lacks, and the shelves they stand on. */
async function loadUntranslated({
  language,
  organizationId,
  productIds,
}: AcademyWork & { organizationId: string }) {
  const [offered, originals, shelves, pages, site] = await Promise.all([
    db.query.products.findMany({
      columns: { id: true },
      where: { archivedAt: { isNull: true }, id: { in: [...productIds] } },
    }),
    db.query.academyCourses.findMany({
      orderBy: (row) => [asc(row.shelfId), asc(row.kind), asc(row.position)],
      where: {
        NOT: { translations: { language } },
        course: { archivedAt: { isNull: true }, organizationId },
        // The company may have written one in this very language.
        language: { ne: language },
        originalId: { isNull: true },
        productId: { in: [...productIds] },
      },
      with: { course: { columns: { title: true } } },
    }),
    db.query.academyShelves.findMany({
      orderBy: { position: "asc" },
      where: { NOT: { titles: { language } }, organizationId },
      with: { titles: true },
    }),
    db.query.brandPages.findMany({ where: { organizationId } }),
    db.query.brandSites
      .findFirst({
        columns: { languages: true },
        where: { organizationId },
        with: { organization: { columns: { name: true } } },
      })
      .then(foundRow),
  ]);

  const [main] = site.languages;

  return {
    company: site.organization.name,
    courses: originals.map(({ course, courseId, line, plan }) => ({
      id: courseId,
      line,
      plan: academyPlanSchema.parse(plan),
      title: course.title,
    })),
    main: pages.find((page) => page.language === main) ?? null,
    page: pages.find((page) => page.language === language) ?? null,
    productIds: offered.map(({ id }) => id),
    shelves: shelves.flatMap(({ id, titles }) => {
      const title = titles.find((own) => own.language === main)?.title;
      return title ? [{ id, title }] : [];
    }),
  };
}

type Untranslated = Awaited<ReturnType<typeof loadUntranslated>>;

/** The page's own words follow the main language's on its rule: once, and again for a new shelf. */
function listPageWords({ main, page, shelves }: Untranslated): AcademyLine[] {
  const canWrite = page && !page.editedAt && (page.line === null || shelves.length > 0);

  return main?.line && canWrite
    ? [
        { kind: "page", text: main.line },
        ...(main.example ? [{ kind: "example" as const, text: main.example }] : []),
      ]
    : [];
}

function toLines(untranslated: Untranslated): AcademyLine[] {
  return [
    ...listPageWords(untranslated),
    ...untranslated.shelves.map(({ title }) => ({ kind: "shelf" as const, text: title })),
    ...untranslated.courses.flatMap(({ line, plan, title }): AcademyLine[] => [
      { kind: "title", text: title },
      { kind: "line", text: line },
      ...plan.map((lesson) => ({ kind: "lesson" as const, text: lesson.title })),
    ]),
  ];
}

export type TranslatedAcademy = {
  courses: { line: string; originalId: string; plan: AcademyPlan; title: string }[];
  page: { example?: string; line: string } | null;
  provenance: LibraryProvenance;
  shelves: { id: string; title: string }[];
};

/** Puts each translated line back where it was read from. */
function toTranslated({
  lines,
  provenance,
  untranslated,
}: {
  lines: readonly string[];
  provenance: LibraryProvenance;
  untranslated: Untranslated;
}): TranslatedAcademy {
  const words = listPageWords(untranslated);
  const { courses, shelves } = untranslated;
  const [line = "", example] = lines.slice(0, words.length);
  const afterShelves = words.length + shelves.length;

  return {
    courses: courses.map(({ id, plan }, index) => {
      const start = courses
        .slice(0, index)
        .reduce((sum, before) => sum + 2 + before.plan.length, afterShelves);

      return {
        line: lines[start + 1] ?? "",
        originalId: id,
        plan: plan.map(({ does }, lesson) => ({ does, title: lines[start + 2 + lesson] ?? "" })),
        title: lines[start] ?? "",
      };
    }),
    page: words.length > 0 ? { line, ...(example && { example }) } : null,
    provenance,
    shelves: shelves.map(({ id }, index) => ({ id, title: lines[words.length + index] ?? "" })),
  };
}

/**
 * Internal workflow bridge. `translated` is null when the page has everything in this language, and
 * a product taken off the page meanwhile isn't among `productIds`.
 */
export async function translateAcademy({
  organizationId,
  runId,
  work,
}: {
  organizationId: string;
  runId: string;
  work: AcademyWork;
}): Promise<{ productIds: string[]; translated: TranslatedAcademy | null }> {
  const untranslated = await loadUntranslated({ ...work, organizationId });
  const lines = toLines(untranslated);
  const { productIds } = untranslated;

  if (lines.length === 0) {
    return { productIds, translated: null };
  }

  const { data, provenance } = await translateLines({
    analytics: { traceId: runId },
    company: untranslated.company,
    language: work.language,
    lines,
  });

  return { productIds, translated: toTranslated({ lines: data.lines, provenance, untranslated }) };
}

async function addTranslation(
  tx: TransactionClient,
  {
    course: { line, originalId, plan, title },
    language,
    organizationId,
    provenance,
  }: Place & { course: TranslatedAcademy["courses"][number]; provenance: LibraryProvenance },
): Promise<void> {
  const home = { organizationId };

  const existing = await tx.query.academyCourses.findFirst({ where: { language, originalId } });

  if (existing) {
    return;
  }

  const course = foundRow(
    await tx
      .insert(tables.courses)
      .values({
        ...home,
        ...toProvenanceData(provenance),
        description: line,
        isPublished: false,
        language,
        normalizedTitle: normalizeString(title),
        outlineStatus: "pending",
        slug: await getAvailableCourseSlug(tx, { home, language, title }),
        title,
        visibility: "public",
      })
      .returning({ id: tables.courses.id }),
  );

  await tx
    .insert(tables.academyCourses)
    .values({ courseId: course.id, language, line, originalId, plan });
}

/** Internal workflow bridge. Its courses keep the main language's place and picture. */
export async function saveTranslatedAcademy({
  language,
  organizationId,
  translated: { courses, page, provenance, shelves },
}: Place & { translated: TranslatedAcademy }): Promise<void> {
  await db.transaction(async (tx) => {
    await lockCourseHome({ homeId: organizationId, transaction: tx });

    if (shelves.length > 0) {
      await tx
        .insert(tables.academyShelfTitles)
        .values(shelves.map(({ id, title }) => ({ language, shelfId: id, title })))
        .onConflictDoNothing();
    }

    if (page) {
      await tx
        .update(tables.brandPages)
        .set(page)
        .where(matching.brandPages({ editedAt: { isNull: true }, language, organizationId }));
    }

    for (const course of courses) {
      // oxlint-disable-next-line no-await-in-loop -- Each course's address has to see the one before it.
      await addTranslation(tx, { course, language, organizationId, provenance });
    }
  });

  revalidateCourseContent(sitePageTags(organizationId));
}
