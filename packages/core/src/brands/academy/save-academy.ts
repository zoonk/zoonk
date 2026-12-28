import "server-only";
import { randomUUIDv7 } from "node:crypto";
import {
  type AcademyCourseKind,
  type Filter,
  type TransactionClient,
  matching,
  tables,
} from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { normalizeString } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { type LibraryProvenance, toProvenanceData } from "../../library/_utils/library-rows";
import { oweTopics } from "../words/owe-words";
import { type ClaimedAcademy, type ClaimedCourse } from "./keep-academy-claims";
import { findLastPlace } from "./last-place";
import { OWN_LIST_COURSES } from "./own-list";

type Page = { language: string; organizationId: string };

/** Some of the page's idea courses, or one product's how-to list, with the places kept for them. */
export type AcademyGroup = {
  /** Each with the id it's saved with, so a group saved again finds it wherever the company moved it. */
  courses: (ClaimedCourse & { id: string })[];
  kind: AcademyCourseKind;
  start: number;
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

  return groups.map(({ courses, kind, productId }, index) => {
    const before = groups
      .slice(0, index)
      .filter((group) => group.kind === kind && group.productId === productId)
      .reduce((sum, group) => sum + group.courses.length, 0);

    return {
      courses: courses.map((course) => ({ ...course, id: randomUUIDv7() })),
      kind,
      start: (placed[index] ?? -1) + 1 + before,
    };
  });
}

/** Enough for a reader to check at once, so the first courses show without waiting for the rest. */
const IDEAS_PER_GROUP = 6;

function toIdeaGroups(ideas: readonly ClaimedCourse[]): ClaimedCourse[][] {
  return Array.from({ length: Math.ceil(ideas.length / IDEAS_PER_GROUP) }, (_, index) =>
    ideas.slice(index * IDEAS_PER_GROUP, (index + 1) * IDEAS_PER_GROUP),
  );
}

/**
 * Puts the page's own words up, and keeps a place for each group of courses, which are saved one
 * group at a time in any order. The line and the box's example are the company's once it edits them.
 * Until then the line follows each writing, which knows everything the page teaches by then, and the
 * other languages' lines follow it.
 */
export async function openAcademy(
  tx: TransactionClient,
  {
    academy: { example, howTo, ideas, promise },
    products,
    ...page
  }: Page & {
    academy: Pick<ClaimedAcademy, "example" | "howTo" | "ideas" | "promise">;
    /** The company's products by the name the writer was given. */
    products: ReadonlyMap<string, string>;
  },
): Promise<AcademyGroup[]> {
  await lockCourseHome({ homeId: page.organizationId, transaction: tx });

  const groups = await keepPlaces(tx, {
    groups: [
      ...toIdeaGroups(ideas).map((courses) => ({
        courses,
        kind: "idea" as const,
        productId: null,
      })),
      ...howTo.flatMap(({ courses, product }) => {
        const productId = products.get(product);
        return productId ? [{ courses, kind: "howTo" as const, productId }] : [];
      }),
    ],
    organizationId: page.organizationId,
  });

  const { language, organizationId } = page;

  if (promise) {
    const unedited = { editedAt: { isNull: true }, organizationId } satisfies Filter<"brandPages">;

    await tx
      .update(tables.brandPages)
      .set({ line: promise, ...(example && { example }) })
      .where(matching.brandPages({ ...unedited, language }));

    await tx
      .update(tables.brandPages)
      .set({ line: null })
      .where(matching.brandPages({ ...unedited, language: { ne: language } }));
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
    group: { courses, kind, start },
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
    const existing = await tx.query.courses.findFirst({ where: { id } });

    if (existing) {
      saved.push({ courseId: id, picture });
    } else if (productId) {
      // oxlint-disable-next-line no-await-in-loop -- Each course's address has to see the one before it.
      await tx.insert(tables.courses).values({
        ...home,
        ...toProvenanceData(provenance),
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

  await oweTopics(tx, organizationId);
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
