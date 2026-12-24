import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type AcademyCourseKind, type TransactionClient } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { normalizeString } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { type LibraryProvenance, toProvenanceData } from "../../library/_utils/library-rows";
import { OWN_LIST_COURSES } from "./get-academy";
import { type ClaimedAcademy, type ClaimedCourse } from "./keep-academy-claims";

type Page = { language: string; organizationId: string };

/** A shelf's courses, or one product's how-to list, with the places kept for them on the page. */
export type AcademyGroup = {
  /** Each with the id it's saved with, so a group saved again finds it wherever the company moved it. */
  courses: (ClaimedCourse & { id: string })[];
  kind: AcademyCourseKind;
  shelfId: string;
  start: number;
};

/** The shelves the page has, by their title in this language, in the page's order. */
async function readShelves(
  tx: TransactionClient,
  { language, organizationId }: Page,
): Promise<Map<string, string>> {
  const titles = await tx.academyShelfTitle.findMany({
    orderBy: { shelf: { position: "asc" } },
    where: { language, shelf: { organizationId } },
  });

  return new Map(titles.map(({ shelfId, title }) => [normalizeString(title), shelfId]));
}

async function addShelf(
  tx: TransactionClient,
  { language, organizationId, title }: Page & { title: string },
): Promise<string> {
  const position = await tx.academyShelf.count({ where: { organizationId } });

  const shelf = await tx.academyShelf.create({
    data: { organizationId, position, titles: { create: { language, title } } },
  });

  return shelf.id;
}

async function openShelves(
  tx: TransactionClient,
  { titles, ...page }: Page & { titles: readonly string[] },
) {
  const shelves = await readShelves(tx, page);
  const known = shelves.size;

  for (const title of titles) {
    const key = normalizeString(title);
    // oxlint-disable-next-line no-await-in-loop -- Shelves take their places in order.
    shelves.set(key, shelves.get(key) ?? (await addShelf(tx, { ...page, title })));
  }

  return { hasNew: shelves.size > known, shelves };
}

/** New courses go after the ones that are there, so nothing the company put in order moves. */
async function keepPlaces(
  tx: TransactionClient,
  groups: readonly (Omit<AcademyGroup, "courses" | "start"> & { courses: ClaimedCourse[] })[],
): Promise<AcademyGroup[]> {
  const placed = await Promise.all(
    groups.map(({ kind, shelfId }) =>
      tx.academyCourse.aggregate({ _max: { position: true }, where: { kind, shelfId } }),
    ),
  );

  return groups.map((group, index) => {
    const before = groups
      .slice(0, index)
      .filter(({ kind, shelfId }) => kind === group.kind && shelfId === group.shelfId)
      .reduce((sum, { courses }) => sum + courses.length, 0);

    return {
      ...group,
      courses: group.courses.map((course) => ({ ...course, id: randomUUIDv7() })),
      start: (placed[index]?._max.position ?? -1) + 1 + before,
    };
  });
}

/**
 * Puts the page's own words and shelves up, and keeps a place for each group of courses, which are
 * saved one group at a time in any order. A new kind of customer gets a shelf of its own at the end.
 * The line and the box's example are the company's once it edits them, and otherwise change only
 * when a new shelf asks for a line that fits it too.
 */
export async function openAcademy(
  tx: TransactionClient,
  {
    academy: { example, howTo, promise, shelves: drafted },
    ...page
  }: Page & { academy: Pick<ClaimedAcademy, "example" | "howTo" | "promise" | "shelves"> },
): Promise<AcademyGroup[]> {
  await lockCourseHome({ homeId: page.organizationId, transaction: tx });

  const { hasNew, shelves } = await openShelves(tx, {
    ...page,
    titles: drafted.map((shelf) => shelf.for),
  });

  const [firstShelf] = shelves.values();

  const groups = await keepPlaces(tx, [
    ...drafted.flatMap(({ courses, for: title }) => {
      const shelfId = shelves.get(normalizeString(title));
      return shelfId ? [{ courses, kind: "idea" as const, shelfId }] : [];
    }),
    ...howTo.flatMap(({ courses, shelf }) => {
      const shelfId = shelves.get(normalizeString(shelf)) ?? firstShelf;
      return shelfId ? [{ courses, kind: "howTo" as const, shelfId }] : [];
    }),
  ]);

  if (promise) {
    await tx.brandPage.updateMany({
      data: { line: promise, ...(example && { example }) },
      where: { ...page, editedAt: null, ...(hasNew ? {} : { line: null }) },
    });
  }

  // A company that fixed its line before anything was written has no example of its own yet.
  if (example) {
    await tx.brandPage.updateMany({ data: { example }, where: { ...page, example: "" } });
  }

  return groups;
}

/** Whoever asked, or asks, a question a course was written from is led to that course. */
async function answerQuestions(
  tx: TransactionClient,
  { courseIds, language }: { courseIds: readonly string[]; language: string },
): Promise<void> {
  const answers = await tx.academyCourse.findMany({
    where: { asked: { courseId: null, language }, courseId: { in: [...courseIds] } },
  });

  await Promise.all(
    answers.flatMap(({ askedId, courseId }) =>
      askedId
        ? tx.brandProblem.updateMany({
            data: { answerable: true, courseId },
            where: { courseId: null, id: askedId },
          })
        : [],
    ),
  );
}

export type SavedCourse = { courseId: string; picture: string };

/**
 * Adds one group's courses to the page, and says which of them show a picture: a product with enough
 * courses for a list of its own shows them as a list. Saved again, the group is found as it was.
 */
export async function saveAcademyGroup(
  tx: TransactionClient,
  {
    group: { courses, kind, shelfId, start },
    language,
    organizationId,
    products,
    provenance,
    questionIds = [],
  }: Page & {
    group: AcademyGroup;
    /** The company's products by the name the writer was given. */
    products: ReadonlyMap<string, string>;
    provenance: LibraryProvenance;
    /** The customers' questions, as the writer read them numbered from 1. */
    questionIds?: readonly string[];
  },
): Promise<SavedCourse[]> {
  await lockCourseHome({ homeId: organizationId, transaction: tx });
  const home = { organizationId };
  const saved: SavedCourse[] = [];

  for (const [index, course] of courses.entries()) {
    const { id, lessons, line, picture, product, question, title } = course;
    const productId = products.get(product);

    // oxlint-disable-next-line no-await-in-loop -- Each course's address has to see the one before it.
    const existing = await tx.course.findUnique({ where: { id } });

    if (existing) {
      saved.push({ courseId: id, picture });
    } else if (productId) {
      // oxlint-disable-next-line no-await-in-loop -- Each course's address has to see the one before it.
      await tx.course.create({
        data: {
          ...home,
          ...toProvenanceData(provenance),
          academyCourse: {
            create: {
              askedId: question === null ? null : (questionIds[question - 1] ?? null),
              kind,
              language,
              line,
              plan: lessons,
              position: start + index,
              productId,
              shelfId,
            },
          },
          description: line,
          id,
          isPublished: false,
          language,
          normalizedTitle: normalizeString(title),
          outlineStatus: "pending",
          // oxlint-disable-next-line no-await-in-loop -- Each course's address has to see the one before it.
          slug: await getAvailableCourseSlug(tx, { home, language, title }),
          title,
          visibility: "public",
        },
      });

      saved.push({ courseId: id, picture });
    }
  }

  await answerQuestions(tx, { courseIds: saved.map(({ courseId }) => courseId), language });

  const [first] = courses;
  const productId = first && products.get(first.product);

  const isList =
    kind === "howTo" &&
    productId !== undefined &&
    (await tx.academyCourse.count({ where: { kind, productId } })) >= OWN_LIST_COURSES;

  return isList ? [] : saved;
}
