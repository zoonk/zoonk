import { type TransactionClient, asc, eq, foundRow, matching, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { PAGE_LIMITS } from "../../brands/pages/page-limits";
import { type FixUnit } from "../_utils/resolved-change";
import { collectionHandler, collectionIds } from "./collection-handler";
import { changesField, sharedRowHandler } from "./shared-row";

const MODEL = "AcademyShelf";
const TABLE = "academy_shelves";

const name = z.string().trim().min(1).max(PAGE_LIMITS.label);
const nameFields = Object.fromEntries(SUPPORTED_LOCALES.map((language) => [language, name]));

/** A group is part of the page, so its history is the page's. */
async function toPageUnit(db: TransactionClient, organizationId: string): Promise<FixUnit> {
  const page = await db.query.brandPages.findFirst({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: { organizationId },
  });

  return page ? { id: page.id, kind: "brandPage" } : { id: organizationId, kind: "organization" };
}

export const academyShelfSet = sharedRowHandler({
  audience: "company",
  fields: nameFields,
  load: async (db, id) => {
    const shelf = await db.query.academyShelves.findFirst({
      where: { id },
      with: { titles: true },
    });

    return (
      shelf && {
        row: Object.fromEntries(shelf.titles.map(({ language, title }) => [language, title])),
        unit: await toPageUnit(db, shelf.organizationId),
      }
    );
  },
  model: MODEL,
  rules:
    'A group of courses on the company\'s page, named after the customers it\'s for: its name by language, such as { "en": "People who work for themselves" }. The page shows names once it has two groups.',
  table: TABLE,
  validate: (row, next) => {
    const missing = Object.keys(next).find(
      (language) => changesField({ next, row }, language) && typeof row[language] !== "string",
    );

    return missing ? `This group isn't on the page in ${missing} yet.` : null;
  },
  write: async (tx, shelfId, values) => {
    for (const [language, title] of Object.entries(values)) {
      foundRow(
        // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
        await tx
          .update(tables.academyShelfTitles)
          .set({ title: name.parse(title) })
          .where(matching.academyShelfTitles({ language, shelfId }))
          .returning({ shelfId: tables.academyShelfTitles.shelfId }),
      );
    }
  },
});

/** A shelf's courses of every kind and state, in the page's order. */
function readPlaces(db: TransactionClient, shelfId: string) {
  return db.query.academyCourses.findMany({
    columns: { courseId: true, kind: true, position: true },
    orderBy: (row) => [asc(row.position), asc(row.courseId)],
    where: { originalId: { isNull: true }, shelfId },
  });
}

/** The named courses trade places among themselves, and every other one stays where it is. */
function trade(all: readonly string[], named: readonly string[]): string[] {
  const asked = new Set(named);
  const queue = [...named];
  return all.map((id) => (asked.has(id) ? (queue.shift() ?? id) : id));
}

export const academyShelfCourses = collectionHandler({
  audience: "company",
  load: async (db, id, after) => {
    const shelf = await db.query.academyShelves.findFirst({ where: { id } });

    if (!shelf) {
      return;
    }

    const asked = collectionIds.parse(after);
    const places = await readPlaces(db, id);
    const named = places.filter(({ courseId }) => asked.includes(courseId));
    const isOneList = new Set(named.map(({ kind }) => kind)).size < 2;

    return {
      before: named.map(({ courseId }) => courseId),
      problem:
        named.length === asked.length && isOneList
          ? undefined
          : "Name each course once, all from one list of this group: its courses, or its how-to lists.",
      roots: {},
      unit: await toPageUnit(db, shelf.organizationId),
    };
  },
  model: MODEL,
  op: "setCourses",
  rules:
    "Course ids of one group from get_academy, in their new order. They trade places among themselves: a course you leave out, hidden or added since, stays where it is. The first course of the first group leads the page. Every language follows the main one's order.",
  schema: collectionIds,
  table: TABLE,
  write: async (tx, id, after) => {
    const { organizationId } = foundRow(await tx.query.academyShelves.findFirst({ where: { id } }));

    // What adds courses to the page holds this lock too, so an order never misses one of them.
    await lockCourseHome({ homeId: organizationId, transaction: tx });

    const named = collectionIds.parse(after);
    const places = await readPlaces(tx, id);
    const kind = places.find(({ courseId }) => courseId === named[0])?.kind;
    const list = places.filter((place) => place.kind === kind);

    const order = trade(
      list.map(({ courseId }) => courseId),
      named,
    );

    const now = new Map(list.map(({ courseId, position }) => [courseId, position]));
    let last = -1;

    for (const [index, courseId] of order.entries()) {
      // Two that share a place part here, so the order is the one asked for.
      const position = Math.max(list[index]?.position ?? 0, last + 1);
      last = position;

      if (now.get(courseId) !== position) {
        foundRow(
          // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
          await tx
            .update(tables.academyCourses)
            .set({ position })
            .where(eq(tables.academyCourses.courseId, courseId))
            .returning({ courseId: tables.academyCourses.courseId }),
        );
      }
    }
  },
});
