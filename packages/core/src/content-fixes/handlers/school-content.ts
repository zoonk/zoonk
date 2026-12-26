import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { z } from "zod";
import { inSharedLibrary } from "../../schools/access/shared-library";
import { planContentSchema } from "../../schools/library/plan-content";
import { correctPlan, findNewestPlan, swapText } from "../../schools/library/store-unit";
import {
  correctTask,
  findNewestTask,
  swapTaskText,
} from "../../schools/library/store-writing-task";
import { type Resolution, changedFields, nonEmptyText, refuse } from "../_utils/resolved-change";
import {
  defineFixHandler,
  fieldChangeSchema,
  fieldTargets,
  idSchema,
  setFieldsSchema,
  toRevertedSet,
  toSetProposal,
} from "./fix-handler";

const ITEM = "CurriculumItem" as const;
const LESSON = "CurriculumItemLesson" as const;
const PLAN = "TeachingPlan" as const;
const TASK = "WritingTask" as const;

/**
 * Nothing to lock here: this connection can't open the library's tables, so each write takes its own lock
 * once it's inside them.
 */
const UNLOCKED = { lockIds: () => [], table: "content_writings" };

const MAX_TITLE = 60;

const itemSetStored = z.object({
  fields: z.array(fieldChangeSchema),
  id: idSchema,
  model: z.literal(ITEM),
  op: z.literal("set"),
});

function findItem(db: TransactionClient, id: string) {
  return inSharedLibrary(db, (library) =>
    library.query.curriculumItems.findFirst({
      columns: { shortTitle: true },
      where: { id, schoolId: SHARED_LIBRARY },
    }),
  );
}

async function resolveTitle(
  db: TransactionClient,
  { id, set }: { id: string; set: Record<string, unknown> },
): Promise<Resolution<z.infer<typeof itemSetStored>>> {
  const item = await findItem(db, id);

  if (!item) {
    return refuse(`No ${ITEM} of ours with id ${id}.`);
  }

  const title = nonEmptyText(set.shortTitle);

  if (Object.keys(set).length !== 1 || !title || title.length > MAX_TITLE) {
    return refuse(`Set shortTitle alone, in ${MAX_TITLE} characters at most.`);
  }

  const fields = changedFields({ shortTitle: item.shortTitle }, [["shortTitle", title]]);

  return fields.length === 0
    ? refuse("It's called that already.")
    : {
        effects: [],
        ok: true,
        stored: { fields, id, model: ITEM, op: "set" },
        unit: { id, kind: "officialItem" },
      };
}

/** The words that stand for an official item in every school's lists. Its own text is the publisher's. */
export const officialItemSet = defineFixHandler({
  ...UNLOCKED,
  apply: async (tx, { fields, id }) => {
    const title = fields.find(({ field }) => field === "shortTitle")?.after;

    await inSharedLibrary(tx, (library) =>
      library
        .update(tables.curriculumItems)
        .set({ shortTitle: z.string().parse(title) })
        .where(eq(tables.curriculumItems.id, id))
        .returning({ id: tables.curriculumItems.id })
        .then(foundRow),
    );
  },
  model: ITEM,
  op: "set",
  proposal: {
    fields: ["shortTitle"],
    rules:
      "Our own words for an official item, in its curriculum's language: what a teacher looks for, never the publisher's text.",
    schema: z.object({ id: idSchema, model: z.literal(ITEM), set: setFieldsSchema }),
  },
  resolve: (db, proposed) => resolveTitle(db, proposed),
  revert: (db, stored) => resolveTitle(db, toRevertedSet(stored)),
  stored: itemSetStored,
  targets: (stored) => fieldTargets(stored),
  toProposed: (stored) => toSetProposal(stored),
});

const linkSchema = z.object({
  checkedAt: z.iso.datetime(),
  checkedBy: z.string().nullable(),
  itemId: idSchema,
  lessonId: idSchema,
  parts: z.array(z.string()),
});

const linkStored = z.object({
  id: idSchema,
  link: linkSchema,
  model: z.literal(LESSON),
  op: z.literal("setTeaches"),
  teaches: z.boolean(),
});

type LinkChange = z.infer<typeof linkStored>;

/** An undo carries the reviewer's word it gives back; nobody can propose one. */
type ProposedLink = {
  id: string;
  link?: LinkChange["link"];
  model: typeof LESSON;
  setTeaches: boolean;
};

const proposedLinkSchema: z.ZodType<ProposedLink> = z.object({
  id: idSchema,
  model: z.literal(LESSON),
  setTeaches: z.literal(false),
});

async function resolveLink(
  db: TransactionClient,
  { id, link: before, setTeaches: teaches }: ProposedLink,
): Promise<Resolution<LinkChange>> {
  const link = await inSharedLibrary(db, (library) =>
    library.query.curriculumItemLessons.findFirst({ where: { id, schoolId: SHARED_LIBRARY } }),
  );

  if (!link) {
    return refuse(`No ${LESSON} of ours with id ${id}.`);
  }

  const { checkedAt, checkedBy, itemId, lessonId, parts } = link;

  if ((checkedAt !== null) === teaches) {
    return refuse(teaches ? "It teaches it already." : "Nobody is told that it teaches it.");
  }

  const kept = checkedAt
    ? { checkedAt: checkedAt.toISOString(), checkedBy, itemId, lessonId, parts }
    : before;

  return kept
    ? {
        effects: [],
        ok: true,
        stored: { id, link: kept, model: LESSON, op: "setTeaches", teaches },
        unit: { id: itemId, kind: "officialItem" },
      }
    : refuse("Only an undo says again that a lesson teaches an item: a reviewer has to check it.");
}

/** A lesson that doesn't teach what its official item asks stops being offered for it, and stays a lesson. */
export const officialLessonSet = defineFixHandler({
  ...UNLOCKED,
  apply: async (tx, { id, link: { checkedAt, checkedBy, parts }, teaches }) => {
    await inSharedLibrary(tx, (library) =>
      library
        .update(tables.curriculumItemLessons)
        .set(
          teaches
            ? { checkedAt: new Date(checkedAt), checkedBy, parts }
            : { checkedAt: null, checkedBy: null },
        )
        .where(eq(tables.curriculumItemLessons.id, id))
        .returning({ id: tables.curriculumItemLessons.id })
        .then(foundRow),
    );
  },
  model: LESSON,
  op: "setTeaches",
  proposal: {
    rules:
      "{ setTeaches: false } when the lesson doesn't teach what the official item asks. The item then counts as not taught by it. A lesson with a mistake is fixed as a lesson instead.",
    schema: proposedLinkSchema,
  },
  resolve: (db, proposed) => resolveLink(db, proposed),
  revert: (db, { id, link, teaches }) =>
    resolveLink(db, { id, link, model: LESSON, setTeaches: !teaches }),
  stored: linkStored,
  targets: ({ id }) => [{ id, model: LESSON, part: "teaches" }],
  toProposed: ({ id, link, teaches }): ProposedLink => ({
    id,
    model: LESSON,
    setTeaches: teaches,
    ...(teaches && { link }),
  }),
});

const swapSchema = z.object({ from: z.string().trim().min(1), to: z.string().trim().min(1) });

const planStored = z.object({
  id: idSchema,
  itemId: idSchema,
  model: z.literal(PLAN),
  op: z.literal("correct"),
  swap: swapSchema,
});

type PlanChange = z.infer<typeof planStored>;

async function resolveCorrection(
  db: TransactionClient,
  { id, swap }: { id: string; swap: PlanChange["swap"] },
): Promise<Resolution<PlanChange>> {
  const plan = await inSharedLibrary(db, (library) => findNewestPlan(library, id));
  const [itemId] = plan?.itemIds ?? [];

  if (!plan || !itemId) {
    return refuse(`No ${PLAN} of ours with id ${id}.`);
  }

  return swapText({ swap, value: planContentSchema.parse(plan.content) })
    ? {
        effects: [],
        ok: true,
        // The newest version is the one that changes, whichever one somebody had open.
        stored: { id: plan.id, itemId, model: PLAN, op: "correct", swap },
        unit: { id: itemId, kind: "officialItem" },
      }
    : refuse(`The newest version doesn't say "${swap.from}", word for word.`);
}

/** Wrong words in a class, put right in a version of its own, which every class that has an older one hears about. */
export const teachingPlanCorrect = defineFixHandler({
  ...UNLOCKED,
  apply: async (tx, { id, swap }) => {
    const corrected = await inSharedLibrary(tx, (library) =>
      correctPlan({ db: library, planId: id, swap }),
    );

    if (!corrected) {
      throw new Error(`The plan ${id} changed since this fix was approved`);
    }
  },
  model: PLAN,
  op: "correct",
  proposal: {
    example: { from: "1/4 is more than 1/3", to: "1/3 is more than 1/4" },
    rules:
      "{ correct: { from, to } } swaps exact words wherever the class, its quick check or its worksheet says them. For a wrong fact, number, key or word; an idea that doesn't work is written again. Quote enough words that nothing else matches.",
    schema: z.object({ correct: swapSchema, id: idSchema, model: z.literal(PLAN) }),
  },
  resolve: (db, { correct, id }) => resolveCorrection(db, { id, swap: correct }),
  revert: (db, { id, swap: { from, to } }) =>
    resolveCorrection(db, { id, swap: { from: to, to: from } }),
  stored: planStored,
  targets: ({ id, swap }) => [{ id, model: PLAN, part: swap.from }],
  toProposed: ({ id, swap }) => ({ correct: swap, id, model: PLAN }),
});

const taskStored = planStored.extend({ model: z.literal(TASK) });
type TaskChange = z.infer<typeof taskStored>;

async function resolveTaskCorrection(
  db: TransactionClient,
  { id, swap }: { id: string; swap: TaskChange["swap"] },
): Promise<Resolution<TaskChange>> {
  const task = await inSharedLibrary(db, (library) => findNewestTask(library, id));

  if (!task) {
    return refuse(`No ${TASK} of ours with id ${id}.`);
  }

  return swapTaskText({ content: task.content, swap })
    ? {
        effects: [],
        ok: true,
        stored: { id: task.id, itemId: task.itemId, model: TASK, op: "correct", swap },
        unit: { id: task.itemId, kind: "officialItem" },
      }
    : refuse(`The newest version doesn't say "${swap.from}", word for word, in words of ours.`);
}

/** Wrong words in something to write, put right for whoever gives it next. What a class was given stays as it was. */
export const writingTaskCorrect = defineFixHandler({
  ...UNLOCKED,
  apply: async (tx, { id, swap }) => {
    const isCorrected = await inSharedLibrary(tx, (library) =>
      correctTask({ db: library, id, swap }),
    );

    if (!isCorrected) {
      throw new Error(`The writing task ${id} changed since this fix was approved`);
    }
  },
  model: TASK,
  op: "correct",
  proposal: {
    example: { from: "for the four winners", to: "for the five winners" },
    rules:
      "{ correct: { from, to } } swaps exact words wherever the title, the request or a text of ours to read first says them. An author's own text never changes here. Quote enough words that nothing else matches.",
    schema: z.object({ correct: swapSchema, id: idSchema, model: z.literal(TASK) }),
  },
  resolve: (db, { correct, id }) => resolveTaskCorrection(db, { id, swap: correct }),
  revert: (db, { id, swap: { from, to } }) =>
    resolveTaskCorrection(db, { id, swap: { from: to, to: from } }),
  stored: taskStored,
  targets: ({ id, swap }) => [{ id, model: TASK, part: swap.from }],
  toProposed: ({ id, swap }) => ({ correct: swap, id, model: TASK }),
});
