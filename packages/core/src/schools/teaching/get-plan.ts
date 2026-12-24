import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { getItemWait } from "../content/get-item-wait";
import { listItemLessons } from "../library/item-lessons";
import {
  type ItemWait,
  type LibraryItem,
  type SharedPlan,
  itemWaitSchema,
  libraryItemSchema,
  sharedPlanSchema,
  writtenLessonSchema,
} from "../library/library-contract";
import { nameItems } from "../library/name-items";
import { getSharedPlan, listItemPlans, pickPlan } from "../library/shared-items";
import { readLibraryItem } from "../library/teaching-tracks";
import { defineSchoolTask } from "../phone/define-school-task";
import { type PlanChanges, comparePlans, planChangesSchema } from "./compare-plans";
import { findNewer, newerPlanSchema } from "./newer-plan";
import { classContentSchema, toClassContent, toOwnClass } from "./own-plan";
import { gradeKeySchema } from "./plan-place";
import {
  type PlanClass,
  type SeenPlan,
  classSchema,
  planSchema,
  seeClassToPlan,
  seePlan,
} from "./see-plan";
import { getTeachingLanguage } from "./teaching-days";

const planPageSchema = z.object({
  changes: planChangesSchema.nullable(),
  content: classContentSchema.nullable(),
  item: libraryItemSchema,
  lessons: z.array(writtenLessonSchema),
  /** Each time's other plan, by its item. */
  names: z.record(z.string(), z.string()),
  newer: newerPlanSchema.nullable(),
  /** The same class written in the languages some of its students read at home. */
  otherLanguages: z.array(
    z.object({ language: z.string(), planId: z.string() }).meta({ id: "PlanLanguage" }),
  ),
  shared: sharedPlanSchema.nullable(),
  /** Null when there's a class to give. */
  wait: itemWaitSchema.nullable(),
});
export type PlanPage = z.output<typeof planPageSchema>;

function pickFor({ plans, schoolClass }: { plans: readonly SharedPlan[]; schoolClass: PlanClass }) {
  return pickPlan({
    age: schoolClass.age,
    language: getTeachingLanguage(schoolClass.languages),
    plans,
  });
}

/** What moved in the last change, from the two copies themselves. */
async function readChanges({
  seen: { own, planId, previous, previousPlanId, undoes },
  shared,
}: {
  seen: SeenPlan;
  shared: SharedPlan;
}): Promise<PlanChanges | null> {
  if (!undoes) {
    return null;
  }

  const isOther = previousPlanId !== null && previousPlanId !== planId;
  const before = isOther ? await getSharedPlan(previousPlanId) : shared;

  return comparePlans({
    after: own ?? toOwnClass(shared.content),
    before: previous ?? toOwnClass((before ?? shared).content),
  });
}

/** Why there's no class to show yet, if there's none. */
function readWait({
  isAsked,
  item,
  schoolClass: { age, languages, school },
  shared,
}: {
  isAsked: boolean;
  item: LibraryItem;
  schoolClass: PlanClass;
  shared: SharedPlan | null;
}): Promise<ItemWait> | null {
  return shared
    ? null
    : getItemWait({
        age,
        isAsked,
        isShared: item.isShared,
        isWriting: item.isWriting,
        itemId: item.id,
        language: getTeachingLanguage(languages),
        schoolId: school.id,
      });
}

/** One planned class with everything its page shows. */
export async function getPlan({
  sessionId,
}: {
  sessionId: string;
}): Promise<SchoolAnswer<PlanPage & { seen: SeenPlan }>> {
  "use cache: private";

  const answer = await askSchool(seePlan, { sessionId });

  if (answer.status !== "ready") {
    return answer;
  }

  const seen = answer.data;
  const itemId = seen?.itemIds[0];

  if (!seen || !itemId) {
    return { status: "notFound" };
  }

  const [item, plans, lessons, mine, names] = await Promise.all([
    readLibraryItem({ itemId, schoolId: seen.class.school.id }),
    listItemPlans(itemId),
    listItemLessons(itemId),
    seen.planId ? getSharedPlan(seen.planId) : null,
    nameItems(seen.class.times.map((time) => time.itemId)),
  ]);

  if (item.status !== "ready") {
    return item;
  }

  const { class: schoolClass } = seen;
  const latest = pickFor({ plans, schoolClass });
  // Planned before anybody wrote it, it shows what's there now, and once it's taught nothing else becomes it.
  const shared = mine ?? (seen.state === "taught" ? null : latest);

  return {
    data: {
      changes: shared && (await readChanges({ seen, shared })),
      content: shared && toClassContent({ content: shared.content, own: seen.own }),
      item: item.data,
      lessons,
      names,
      newer: findNewer({ latest, mine, plans, seenPlanId: seen.seenPlanId }),
      otherLanguages: listOtherLanguages({ plans, shared }),
      seen,
      shared,
      // A class that was taught waits for nothing.
      wait:
        seen.state === "taught"
          ? null
          : await readWait({ isAsked: true, item: item.data, schoolClass, shared }),
    },
    status: "ready",
  };
}

function listOtherLanguages({
  plans,
  shared,
}: {
  plans: readonly SharedPlan[];
  shared: SharedPlan | null;
}) {
  const others = plans.filter(
    ({ language, stage }) => shared && stage === shared.stage && language !== shared.language,
  );

  return [...new Map(others.toReversed().map((plan) => [plan.language, plan.id]))].map(
    ([language, planId]) => ({ language, planId }),
  );
}

/** A class somebody is about to plan on an item, before anything is saved. */
export async function getPlanDraft({
  classSubjectId,
  gradeKey,
  itemId,
}: {
  classSubjectId: string;
  gradeKey: string | null;
  itemId: string;
}): Promise<SchoolAnswer<PlanPage & { class: PlanClass }>> {
  "use cache: private";

  const found = await askSchool(seeClassToPlan, { classSubjectId, gradeKey });

  if (found.status !== "ready") {
    return found;
  }

  const [item, plans, lessons] = await Promise.all([
    readLibraryItem({ itemId, schoolId: found.data.school.id }),
    listItemPlans(itemId),
    listItemLessons(itemId),
  ]);

  if (item.status !== "ready") {
    return item;
  }

  const schoolClass = found.data;
  const shared = pickFor({ plans, schoolClass });

  return {
    data: {
      changes: null,
      class: schoolClass,
      content: shared && toClassContent({ content: shared.content, own: null }),
      item: item.data,
      lessons,
      names: await nameItems(schoolClass.times.map((time) => time.itemId)),
      newer: null,
      otherLanguages: listOtherLanguages({ plans, shared }),
      shared,
      wait: await readWait({ isAsked: false, item: item.data, schoolClass, shared }),
    },
    status: "ready",
  };
}

export const openPlan = defineSchoolTask({
  input: z.strictObject({ sessionId: uuidSchema() }),
  name: "openPlan",
  output: planPageSchema.extend({ seen: planSchema }),
  run: getPlan,
});

export const openPlanDraft = defineSchoolTask({
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    gradeKey: gradeKeySchema,
    itemId: uuidSchema(),
  }),
  name: "openPlanDraft",
  output: planPageSchema.extend({ class: classSchema }),
  run: getPlanDraft,
});
