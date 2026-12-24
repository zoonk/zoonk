import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { COURSE_LIST_CACHE_TAG, SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { placeCourse } from "../../library/official-units/place-course";
import {
  type ItemSkills,
  type TaughtProof,
  type TeachingPlan,
  type UnitLesson,
} from "../../library/official-units/school-unit-contract";
import { changeSharedLibrary } from "../access/shared-library";
import { toJson } from "../work/to-json";
import { READY_PLAN, planChecksSchema, planContentSchema, toItemsKey } from "./plan-content";

type LibraryDb = Parameters<Parameters<typeof changeSharedLibrary>[0]>[0];

/** What was written for some items, whole or a piece at a time, and the grade and subject it was for. */
export type WrittenUnit = {
  /** Null while nobody has written its lessons. */
  courseId: string | null;
  gradeKey: string;
  itemSkills: readonly ItemSkills[];
  /** The items its codes stand for, or the publisher's id of the curriculum to find them in. */
  items: { curriculumId: string; ids: Readonly<Record<string, string>> } | { curriculum: string };
  lessons: readonly (Pick<UnitLesson, "lessonId"> & {
    proofs: readonly TaughtProof[];
    status: "ready" | "stopped";
  })[];
  plans: readonly TeachingPlan[];
  subjectKey: string;
  unit: { model: string; promptVersion: string; runId: string };
};

type ItemIds = ReadonlyMap<string, string>;

/** Codes repeat between grades, so an item is found by its code, its grade and its subject. */
async function findItems({
  db,
  written: { gradeKey, items: asked, plans, subjectKey },
}: {
  db: LibraryDb;
  written: WrittenUnit;
}): Promise<{ frameworkId: string; ids: ItemIds }> {
  if ("ids" in asked) {
    return { frameworkId: asked.curriculumId, ids: new Map(Object.entries(asked.ids)) };
  }

  const { curriculum } = asked;
  const codes = [...new Set(plans.flatMap((plan) => plan.codes))];

  const items = await db.curriculumItem.findMany({
    select: { code: true, frameworkId: true, id: true },
    where: {
      code: { in: codes },
      framework: { publisherId: curriculum },
      gradeKeys: { has: gradeKey },
      schoolId: SHARED_LIBRARY,
      subjectKeys: { has: subjectKey },
    },
  });

  const ids = new Map(items.map(({ code, id }) => [code ?? "", id]));
  const lost = codes.filter((code) => !ids.has(code));
  const [first] = items;

  if (!first || lost.length > 0) {
    throw new Error(`${curriculum} has no ${lost.join(", ")} in ${subjectKey}, ${gradeKey}`);
  }

  return { frameworkId: first.frameworkId, ids };
}

/** A lesson teaches an item only once a reviewer said it does, part by part. */
async function linkLessons({
  db,
  ids,
  lessons,
}: {
  db: LibraryDb;
  ids: ItemIds;
  lessons: WrittenUnit["lessons"];
}): Promise<void> {
  const links = lessons
    .filter(({ status }) => status === "ready")
    .flatMap(({ lessonId, proofs }) =>
      [...Map.groupBy(proofs, ({ code }) => code)].flatMap(([code, own]) => {
        const taught = own.filter(({ isTaught }) => isTaught);
        const itemId = ids.get(code);
        const [first] = taught;

        return itemId && first
          ? [{ checkedBy: first.model, itemId, lessonId, parts: taught.map(({ asks }) => asks) }]
          : [];
      }),
    );

  // One transaction has one connection, so these take turns.
  for (const { checkedBy, itemId, lessonId, parts } of links) {
    const data = { checkedAt: new Date(), checkedBy, parts };

    // oxlint-disable-next-line no-await-in-loop -- See above.
    await db.curriculumItemLesson.upsert({
      create: { ...data, itemId, lessonId },
      update: data,
      where: { itemLesson: { itemId, lessonId } },
    });
  }
}

async function linkSkills({
  db,
  ids,
  written: { itemSkills, unit },
}: {
  db: LibraryDb;
  ids: ItemIds;
  written: WrittenUnit;
}): Promise<void> {
  await db.curriculumItemSkill.createMany({
    data: itemSkills.flatMap(({ code, skillIds }) => {
      const itemId = ids.get(code);

      return itemId
        ? skillIds.map((skillId) => ({
            itemId,
            linkedBy: unit.model,
            share: 1 / skillIds.length,
            skillId,
          }))
        : [];
    }),
    skipDuplicates: true,
  });
}

type PlanPlace = { itemIds: string[]; language: string; stage: ContentStage | null };
type PlanWritten = { model: string | null; promptVersion: string | null; runId: string | null };

/** One plan's next version. A version never changes: whoever printed one keeps what they printed. */
export async function addPlanVersion({
  checks,
  content,
  db,
  place: { itemIds, language, stage },
  written,
}: {
  checks: unknown;
  content: unknown;
  db: LibraryDb;
  place: PlanPlace;
  written: PlanWritten;
}): Promise<string> {
  const itemsKey = toItemsKey(itemIds);
  const versions = { itemsKey, language, schoolId: SHARED_LIBRARY, stage };
  await db.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${itemsKey}, 0))::text`;

  const last = await db.teachingPlan.findFirst({
    orderBy: { version: "desc" },
    select: { version: true },
    where: versions,
  });

  const { id } = await db.teachingPlan.create({
    data: {
      ...written,
      checks: toJson(planChecksSchema.parse(checks)),
      content: toJson(planContentSchema.parse(content)),
      generatedAt: new Date(),
      itemIds: itemIds.toSorted(),
      itemsKey,
      language,
      stage,
      version: (last?.version ?? 0) + 1,
    },
    select: { id: true },
  });

  return id;
}

/**
 * The one way a written unit reaches schools: its plans, what each lesson was proven to teach, and the skills
 * behind each item. A run that saves twice saves once. Pass `tags` to `revalidateCourseContent`.
 */
export async function storeSchoolUnit(written: WrittenUnit): Promise<{ tags: string[] }> {
  const { courseId, gradeKey, lessons, plans, subjectKey, unit } = written;

  const frameworkId = await changeSharedLibrary(async (db) => {
    const { frameworkId: found, ids } = await findItems({ db, written });
    await linkLessons({ db, ids, lessons });
    await linkSkills({ db, ids, written });

    for (const {
      codes,
      findings,
      fixes,
      language,
      models,
      parts,
      proofs,
      stage,
      status,
      ...content
    } of plans) {
      const itemIds = codes.flatMap((code) => ids.get(code) ?? []);

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const saved = await db.teachingPlan.count({
        where: { itemsKey: toItemsKey(itemIds), language, runId: unit.runId, stage },
      });

      if (saved === 0) {
        // oxlint-disable-next-line no-await-in-loop -- See above.
        await addPlanVersion({
          checks: { findings, fixes, models, parts, proofs, status },
          content,
          db,
          place: { itemIds, language, stage },
          written: {
            model: models[0] ?? unit.model,
            promptVersion: unit.promptVersion,
            runId: unit.runId,
          },
        });
      }
    }

    return found;
  });

  if (courseId) {
    await placeCourse({ courseId, curriculumId: frameworkId, gradeKey, subjectKey });
  }

  return { tags: [COURSE_LIST_CACHE_TAG, SCHOOL_LIBRARY_CACHE_TAG] };
}

/** The newest version of a plan, whichever one somebody had open. Null when it isn't one of ours. */
export async function findNewestPlan(db: LibraryDb, planId: string) {
  const plan = await db.teachingPlan.findFirst({
    where: { ...READY_PLAN, id: planId, schoolId: SHARED_LIBRARY },
  });

  return (
    plan &&
    db.teachingPlan.findFirst({
      orderBy: { version: "desc" },
      where: {
        ...READY_PLAN,
        itemsKey: plan.itemsKey,
        language: plan.language,
        schoolId: SHARED_LIBRARY,
        stage: plan.stage,
      },
    })
  );
}

/**
 * Puts right a wrong fact in the newest plan, as a version of its own that says which words changed. Every
 * class that has an older one hears about it once. Null when the words aren't there word for word. Only an
 * approved content fix calls it.
 */
export async function correctPlan({
  db,
  planId,
  swap,
}: {
  db: LibraryDb;
  planId: string;
  swap: { from: string; to: string };
}): Promise<string | null> {
  const plan = await findNewestPlan(db, planId);
  const content = plan && swapText({ swap, value: planContentSchema.parse(plan.content) });

  return plan && content
    ? addPlanVersion({
        checks: { ...planChecksSchema.parse(plan.checks), corrects: [swap] },
        content,
        db,
        place: plan,
        written: { model: plan.model, promptVersion: plan.promptVersion, runId: plan.runId },
      })
    : null;
}

/** The same content with these words changed wherever they are, or null when they're nowhere. */
export function swapText<Value>({
  swap: { from, to },
  value,
}: {
  swap: { from: string; to: string };
  value: Value;
}): Value | null {
  let isFound = false;

  const swapped: unknown = JSON.parse(JSON.stringify(value), (_key, entry: unknown) => {
    if (typeof entry !== "string" || !entry.includes(from)) {
      return entry;
    }

    isFound = true;
    return entry.replaceAll(from, to);
  });

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the words inside its texts changed, so it's still a `Value`.
  return isFound ? (swapped as Value) : null;
}
