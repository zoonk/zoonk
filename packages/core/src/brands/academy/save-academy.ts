import "server-only";
import {
  type BrandAcademy,
  type BrandAcademyCourse,
} from "@zoonk/ai/tasks/brands/write-brand-academy";
import { type AcademyCourseKind, type TransactionClient } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { normalizeString } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { type LibraryProvenance, toProvenanceData } from "../../library/_utils/library-rows";
import { type AcademyPlan } from "./academy-plan";

type Place = { kind: AcademyCourseKind; position: number; productId: string; shelfId: string };

type AcademySave = {
  academy: Pick<BrandAcademy, "howTo" | "shelves">;
  language: string;
  organizationId: string;
  /** The company's products by the name the writer was given. */
  products: ReadonlyMap<string, string>;
  provenance: LibraryProvenance;
};

/** The shelves the page has, by their title in this language. */
async function readShelves(
  tx: TransactionClient,
  { language, organizationId }: Pick<AcademySave, "language" | "organizationId">,
): Promise<Map<string, string>> {
  const titles = await tx.academyShelfTitle.findMany({
    where: { language, shelf: { organizationId } },
  });

  return new Map(titles.map(({ shelfId, title }) => [normalizeString(title), shelfId]));
}

async function addShelf(
  tx: TransactionClient,
  { language, organizationId, title }: { language: string; organizationId: string; title: string },
): Promise<string> {
  const position = await tx.academyShelf.count({ where: { organizationId } });

  const shelf = await tx.academyShelf.create({
    data: { organizationId, position, titles: { create: { language, title } } },
  });

  return shelf.id;
}

/** New courses go after the ones that are there, so nothing the company put in order moves. */
async function findNextPosition(
  tx: TransactionClient,
  where: Pick<Place, "kind" | "shelfId">,
): Promise<number> {
  const last = await tx.academyCourse.aggregate({ _max: { position: true }, where });
  return (last._max.position ?? -1) + 1;
}

async function addCourse(
  tx: TransactionClient,
  {
    course,
    language,
    organizationId,
    place,
    provenance,
  }: Pick<AcademySave, "language" | "organizationId" | "provenance"> & {
    course: BrandAcademyCourse;
    place: Place;
  },
): Promise<void> {
  const home = { organizationId };
  const { line, lessons, title } = course;

  await tx.course.create({
    data: {
      ...home,
      ...toProvenanceData(provenance),
      academyCourse: { create: { ...place, language, line, plan: lessons satisfies AcademyPlan } },
      description: line,
      isPublished: false,
      language,
      normalizedTitle: normalizeString(title),
      outlineStatus: "pending",
      slug: await getAvailableCourseSlug(tx, { home, language, title }),
      title,
      visibility: "public",
    },
  });
}

async function addCourses(
  tx: TransactionClient,
  {
    courses,
    kind,
    save,
    shelfId,
  }: {
    courses: readonly BrandAcademyCourse[];
    kind: AcademyCourseKind;
    save: AcademySave;
    shelfId: string;
  },
): Promise<void> {
  const start = await findNextPosition(tx, { kind, shelfId });

  const placed = courses.flatMap((course) => {
    const productId = save.products.get(course.product);
    return productId ? [{ course, productId }] : [];
  });

  // One at a time: each course's address depends on the ones already saved.
  for (const [index, { course, productId }] of placed.entries()) {
    // oxlint-disable-next-line no-await-in-loop -- Each slug has to see the one before it.
    await addCourse(tx, {
      course,
      language: save.language,
      organizationId: save.organizationId,
      place: { kind, position: start + index, productId, shelfId },
      provenance: save.provenance,
    });
  }
}

/**
 * Adds what the writer made to the company's page, in the page's main language: a shelf's courses
 * after the ones it has, a new kind of customer on a shelf of its own at the end.
 */
export async function saveAcademy(tx: TransactionClient, save: AcademySave): Promise<void> {
  const { academy, language, organizationId } = save;
  await lockCourseHome({ homeId: organizationId, transaction: tx });
  const shelves = await readShelves(tx, { language, organizationId });

  for (const { courses, for: title } of academy.shelves) {
    const key = normalizeString(title);
    // oxlint-disable-next-line no-await-in-loop -- Shelves take their places in order.
    const shelfId = shelves.get(key) ?? (await addShelf(tx, { language, organizationId, title }));
    shelves.set(key, shelfId);
    // oxlint-disable-next-line no-await-in-loop -- Their courses share one home lock.
    await addCourses(tx, { courses, kind: "idea", save, shelfId });
  }

  const [firstShelf] = shelves.values();

  for (const { courses, shelf } of academy.howTo) {
    const shelfId = shelves.get(normalizeString(shelf)) ?? firstShelf;

    if (shelfId) {
      // oxlint-disable-next-line no-await-in-loop -- Their courses share one home lock.
      await addCourses(tx, { courses, kind: "howTo", save, shelfId });
    }
  }
}
