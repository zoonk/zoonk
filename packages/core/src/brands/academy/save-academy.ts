import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type AcademyCourseKind, type TransactionClient, matching, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { normalizeString } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { type LibraryProvenance, toProvenanceData } from "../../library/_utils/library-rows";
import { type ClaimedAcademy, type ClaimedCourse } from "./keep-academy-claims";
import { findLastPlace } from "./last-place";
import { OWN_LIST_COURSES } from "./own-list";
import { openShelfTopics } from "./shelf-topics";

type Page = { language: string; organizationId: string };

/** One topic's courses, or one product's how-to list, with the places kept for them on the page. */
export type AcademyGroup = {
  /** Each with the id it's saved with, so a group saved again finds it wherever the company moved it. */
  courses: (ClaimedCourse & { id: string })[];
  kind: AcademyCourseKind;
  start: number;
  topicId: string | null;
};

type NewGroup = Omit<AcademyGroup, "courses" | "start"> & {
  courses: ClaimedCourse[];
  /** Whose how-to list it goes on. Null for ideas, which share one list. */
  productId: string | null;
};

/** New courses go after the ones that are there, so nothing the company put in order moves. */
async function keepPlaces(
  tx: TransactionClient,
  { groups, organizationId }: { groups: readonly NewGroup[]; organizationId: string },
): Promise<AcademyGroup[]> {
  const placed = await Promise.all(
    groups.map(({ kind, productId }) =>
      findLastPlace(tx, { kind, organizationId, productId: productId ?? undefined }),
    ),
  );

  return groups.map(({ courses, kind, productId, topicId }, index) => {
    const before = groups
      .slice(0, index)
      .filter((group) => group.kind === kind && group.productId === productId)
      .reduce((sum, group) => sum + group.courses.length, 0);

    return {
      courses: courses.map((course) => ({ ...course, id: randomUUIDv7() })),
      kind,
      start: (placed[index] ?? -1) + 1 + before,
      topicId,
    };
  });
}

/**
 * Puts the page's own words and topics up, and keeps a place for each group of courses, which are
 * saved one group at a time in any order. A new topic goes last. The line and the box's example are
 * the company's once it edits them, and otherwise change only when a new topic asks for a line that
 * fits it too.
 */
export async function openAcademy(
  tx: TransactionClient,
  {
    academy: { example, howTo, promise, shelves },
    products,
    ...page
  }: Page & {
    academy: Pick<ClaimedAcademy, "example" | "howTo" | "promise" | "shelves">;
    /** The company's products by the name the writer was given. */
    products: ReadonlyMap<string, string>;
  },
): Promise<AcademyGroup[]> {
  await lockCourseHome({ homeId: page.organizationId, transaction: tx });

  const { hasNew, topics } = await openShelfTopics(tx, { ...page, shelves });

  const groups = await keepPlaces(tx, {
    groups: [
      ...topics.map(({ courses, topicId }) => ({
        courses,
        kind: "idea" as const,
        productId: null,
        topicId,
      })),
      ...howTo.flatMap(({ courses, product }) => {
        const productId = products.get(product);
        return productId ? [{ courses, kind: "howTo" as const, productId, topicId: null }] : [];
      }),
    ],
    organizationId: page.organizationId,
  });

  if (promise) {
    await tx
      .update(tables.brandPages)
      .set({ line: promise, ...(example && { example }) })
      .where(
        matching.brandPages({
          ...page,
          editedAt: { isNull: true },
          ...(hasNew ? {} : { line: { isNull: true } }),
        }),
      );
  }

  // A company that fixed its line before anything was written has no example of its own yet.
  if (example) {
    await tx
      .update(tables.brandPages)
      .set({ example })
      .where(matching.brandPages({ ...page, example: "" }));
  }

  return groups;
}

/** Whoever asked, or asks, a question a course was written from is led to that course. */
async function answerQuestions(
  tx: TransactionClient,
  { courseIds, language }: { courseIds: readonly string[]; language: string },
): Promise<void> {
  const answers = await tx.query.academyCourses.findMany({
    where: { asked: { courseId: { isNull: true }, language }, courseId: { in: [...courseIds] } },
  });

  await Promise.all(
    answers.flatMap(({ askedId, courseId }) =>
      askedId
        ? tx
            .update(tables.brandProblems)
            .set({ answerable: true, courseId })
            .where(matching.brandProblems({ courseId: { isNull: true }, id: askedId }))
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
    group: { courses, kind, start, topicId },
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

  // The company can take the topic off while its courses are being checked.
  const topic = topicId ? await tx.query.brandTopics.findFirst({ where: { id: topicId } }) : null;

  for (const [index, course] of courses.entries()) {
    const { id, lessons, line, picture, product, question, title } = course;
    const productId = products.get(product);

    // oxlint-disable-next-line no-await-in-loop -- Each course's address has to see the one before it.
    const existing = await tx.query.courses.findFirst({ where: { id } });

    if (existing) {
      saved.push({ courseId: id, picture });
    } else if (productId) {
      // oxlint-disable-next-line no-await-in-loop -- Each course's address has to see the one before it.
      await tx.insert(tables.courses).values({
        ...home,
        ...toProvenanceData(provenance),
        brandTopicId: topic?.id,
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
      });

      // oxlint-disable-next-line no-await-in-loop -- It belongs to the course above.
      await tx
        .insert(tables.academyCourses)
        .values({
          askedId: question === null ? null : (questionIds[question - 1] ?? null),
          courseId: id,
          kind,
          language,
          line,
          plan: lessons,
          position: start + index,
          productId,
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
    (await tx.$count(tables.academyCourses, matching.academyCourses({ kind, productId }))) >=
      OWN_LIST_COURSES;

  return isList ? [] : saved;
}
