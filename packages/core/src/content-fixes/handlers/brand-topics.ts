import { type TransactionClient, eq, foundRow, matching, max, tables } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { PAGE_LIMITS } from "../../brands/pages/page-limits";
import { type Json } from "../_utils/resolved-change";
import { createHandler } from "./company-create";
import { idSchema } from "./fix-handler";
import { pageRowRemoval } from "./page-row-removal";
import { toPageUnit } from "./page-unit";
import { changesField, sharedRowHandler } from "./shared-row";

const MODEL = "BrandTopic";
const TABLE = "brand_topics";

const name = z.string().trim().min(1).max(PAGE_LIMITS.label);

const nameFields = Object.fromEntries(
  SUPPORTED_LOCALES.map((language) => [language, name.nullable()]),
);

const namesSchema = z.partialRecord(z.enum(SUPPORTED_LOCALES), name);

type Names = z.infer<typeof namesSchema>;

/** A topic is found by its name, so a page has each once. */
async function nameProblem(
  db: TransactionClient,
  { id, names, organizationId }: { id: string; names: Names; organizationId: string },
): Promise<string | null> {
  const others = await db.query.brandTopicWords.findMany({
    where: { topic: { organizationId }, topicId: { ne: id } },
  });

  const taken = Object.entries(names).find(([language, said]) =>
    others.some(
      (other) =>
        other.language === language && normalizeString(other.name) === normalizeString(said),
    ),
  );

  return taken ? `The page has a topic called ${taken[1]} already.` : null;
}

async function saveNames(
  tx: TransactionClient,
  { names, topicId }: { names: Record<string, Json>; topicId: string },
): Promise<void> {
  const words = Object.entries(names).flatMap(([language, said]) =>
    said === null ? [] : [{ language, name: name.parse(said), topicId }],
  );

  if (words.length > 0) {
    await tx.insert(tables.brandTopicWords).values(words);
  }
}

const readNames = (words: readonly { language: string; name: string }[]) =>
  Object.fromEntries(words.map((said) => [said.language, said.name]));

export const brandTopicSet = sharedRowHandler({
  audience: "company",
  fields: nameFields,
  load: async (db, id) => {
    const topic = await db.query.brandTopics.findFirst({ where: { id }, with: { words: true } });

    return (
      topic && { row: readNames(topic.words), unit: await toPageUnit(db, topic.organizationId) }
    );
  },
  model: MODEL,
  rules:
    'A topic people pick courses by, named after what they want to do in one or two words, by language, such as { "en": "Getting paid" }. Never a product\'s name when the company has several. null takes a language\'s name off.',
  table: TABLE,
  validate: async (row, next, { db, id }) => {
    const topic = foundRow(await db.query.brandTopics.findFirst({ where: { id } }));

    const names = Object.fromEntries(
      Object.entries(next).filter(
        ([language, said]) => said !== null && changesField({ next, row }, language),
      ),
    );

    if (Object.values(next).every((said) => said === null)) {
      return "A topic needs a name.";
    }

    return nameProblem(db, {
      id,
      names: namesSchema.parse(names),
      organizationId: topic.organizationId,
    });
  },
  write: async (tx, topicId, values) => {
    const languages = Object.keys(values);

    await tx
      .delete(tables.brandTopicWords)
      .where(matching.brandTopicWords({ language: { in: languages }, topicId }));

    await saveNames(tx, { names: values, topicId });
  },
});

const placedSchema = z.object({ id: idSchema, topicId: idSchema.nullable() });

/** Puts courses on the topics they were on, or on none. */
async function placeOnTopics(
  tx: TransactionClient,
  {
    courses,
    organizationId,
  }: { courses: readonly z.infer<typeof placedSchema>[]; organizationId: string },
): Promise<void> {
  const topics = await tx.query.brandTopics.findMany({
    columns: { id: true },
    where: { organizationId },
  });

  for (const [topicId, placed] of Map.groupBy(courses, (course) => course.topicId)) {
    const isThere = topics.some(({ id }) => id === topicId);

    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
    await tx
      .update(tables.courses)
      .set({ brandTopicId: isThere ? topicId : null })
      .where(matching.courses({ id: { in: placed.map(({ id }) => id) }, organizationId }));
  }
}

const stateSchema = z.object({
  /** The courses that were on it, which have no topic while it's gone. */
  courseIds: z.array(idSchema),
  /** Where the ones that came with it were before, once what added it is undone. */
  former: z.array(placedSchema).default([]),
  organizationId: idSchema,
  position: z.int(),
  useIds: z.array(idSchema),
});

export const brandTopicRemoval = pageRowRemoval({
  kept: ({ former }) => ({ former }),
  load: async (db, id) => {
    const topic = await db.query.brandTopics.findFirst({
      where: { id },
      with: {
        courses: { columns: { id: true }, orderBy: { id: "asc" } },
        uses: { columns: { id: true }, orderBy: { id: "asc" } },
        words: { orderBy: { language: "asc" } },
      },
    });

    return (
      topic && {
        fields: readNames(topic.words),
        state: {
          courseIds: topic.courses.map((course) => course.id),
          former: [],
          organizationId: topic.organizationId,
          position: topic.position,
          useIds: topic.uses.map((use) => use.id),
        },
        unit: await toPageUnit(db, topic.organizationId),
      }
    );
  },
  model: MODEL,
  putBack: async (tx, { fields, id, state: { courseIds, organizationId, position, useIds } }) => {
    await tx.insert(tables.brandTopics).values({ id, organizationId, position });

    await saveNames(tx, { names: fields, topicId: id });

    // One moved to another topic since stays there.
    await tx
      .update(tables.courses)
      .set({ brandTopicId: id })
      .where(
        matching.courses({ brandTopicId: { isNull: true }, id: { in: courseIds }, organizationId }),
      );

    await tx
      .update(tables.productUses)
      .set({ topicId: id })
      .where(matching.productUses({ id: { in: useIds }, topicId: { isNull: true } }));
  },
  remove: async (tx, { id, state: { courseIds, former, organizationId } }) => {
    // One moved to another topic since stays there.
    await placeOnTopics(tx, {
      courses: former.filter((course) => courseIds.includes(course.id)),
      organizationId,
    });

    foundRow(
      await tx
        .delete(tables.brandTopics)
        .where(eq(tables.brandTopics.id, id))
        .returning({ id: tables.brandTopics.id }),
    );
  },
  rules: "Its courses stay on the page, on no topic.",
  state: stateSchema,
  table: TABLE,
});

const names = namesSchema.refine((said) => Object.keys(said).length > 0, {
  error: "Name it in one language at least",
});

const newTopicFields = z.strictObject({
  courseIds: z
    .array(idSchema)
    .default([])
    .meta({ description: "placeIds from get_academy of the ideas to put on it" }),
  names,
});

/** The courses a new topic takes, each with the topic it was on. */
async function findTaken(
  db: TransactionClient,
  { courseIds, organizationId }: { courseIds: readonly string[]; organizationId: string },
): Promise<{ courses: z.infer<typeof placedSchema>[] } | { problem: string }> {
  const found = await db.query.courses.findMany({
    columns: { brandTopicId: true, id: true },
    orderBy: { id: "asc" },
    where: {
      academyCourse: { kind: "idea", originalId: { isNull: true } },
      id: { in: [...courseIds] },
      organizationId,
    },
  });

  const missing = courseIds.find((id) => !found.some((course) => course.id === id));

  return missing
    ? { problem: `No course with placeId ${missing} among the page's ideas.` }
    : { courses: found.map(({ brandTopicId, id }) => ({ id, topicId: brandTopicId })) };
}

export const brandTopicCreate = createHandler({
  example: { names: { en: "Getting paid" } },
  fields: newTopicFields,
  model: MODEL,
  prepare: async (db, { fields: { courseIds, names: said }, id, organizationId }) => {
    const problem = await nameProblem(db, { id, names: said, organizationId });

    if (problem) {
      return { problem };
    }

    const taken = await findTaken(db, { courseIds, organizationId });
    return "problem" in taken ? taken : { row: { ...taken, names: said } };
  },
  row: z.strictObject({ courses: z.array(placedSchema), names }),
  rules:
    "create: { names, courseIds? } adds a topic, last on the page, with its name by language and the courses to put on it. People see it once it has one.",
  table: TABLE,
  toFields: ({ courses, names: said }) => ({ courseIds: courses.map(({ id }) => id), names: said }),
  undo: (db, id, _scope, { courses }) =>
    brandTopicRemoval.undoCreate(db, { id, kept: { former: courses } }),
  unit: (_id, _row, { db, organizationId }) => toPageUnit(db, organizationId),
  write: async (tx, { id, organizationId, row }) => {
    const [last] = await tx
      .select({ position: max(tables.brandTopics.position) })
      .from(tables.brandTopics)
      .where(eq(tables.brandTopics.organizationId, organizationId));

    await tx
      .insert(tables.brandTopics)
      .values({ id, organizationId, position: (last?.position ?? -1) + 1 });

    await saveNames(tx, { names: row.names, topicId: id });

    await placeOnTopics(tx, {
      courses: row.courses.map((course) => ({ ...course, topicId: id })),
      organizationId,
    });
  },
});
