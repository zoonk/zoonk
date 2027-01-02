import "server-only";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { getItemWait } from "../content/get-item-wait";
import { listItemLessons } from "../library/item-lessons";
import {
  type ItemWait,
  type LibraryItem,
  type SharedPlan,
  type WrittenLesson,
} from "../library/library-contract";
import { nameItems } from "../library/name-items";
import { getSharedPlan, listItemPlans, pickPlan } from "../library/shared-items";
import { readLibraryItem } from "../library/teaching-tracks";
import { type PlanChanges, comparePlans } from "./compare-plans";
import { type NewerPlan, findNewer } from "./newer-plan";
import { type ClassContent, toClassContent, toOwnClass } from "./own-plan";
import { type OwnVersion, readOwnVersions } from "./own-versions";
import { type PlanClass, type SeenPlan, seePlan } from "./see-plan";
import { getTeachingLanguage } from "./teaching-days";

export type PlanPage = {
  changes: PlanChanges | null;
  content: ClassContent | null;
  item: LibraryItem;
  lessons: WrittenLesson[];
  /** Each time's other plan, by its item. */
  names: Record<string, string>;
  newer: NewerPlan | null;
  /** How they changed it for another class of theirs, while this one is still as everybody has it. */
  own: { className: string; versionId: string } | null;
  /** The same class written in the languages some of its students read at home. */
  otherLanguages: { language: string; planId: string }[];
  shared: SharedPlan | null;
  /** Null when there's a class to give. */
  wait: ItemWait | null;
};

/** What another plan of the class is about, for each time that has one. */
async function nameTimes(times: PlanClass["times"]): Promise<Record<string, string>> {
  const items = await nameItems(times.map(({ itemId }) => itemId));
  return Object.fromEntries(items.map(({ id, title }) => [id, title]));
}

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

  const { hasLessons } = seen.class;

  const [item, plans, lessons, mine, names] = await Promise.all([
    readLibraryItem({ ask: askSchool, itemId, schoolId: seen.class.school.id }),
    hasLessons ? listItemPlans(itemId) : [],
    hasLessons
      ? listItemLessons({ itemId, language: getTeachingLanguage(seen.class.languages) })
      : [],
    hasLessons && seen.planId ? getSharedPlan(seen.planId) : null,
    nameTimes(seen.class.times),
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
      own:
        shared && seen.isMine && seen.may.change && !seen.own
          ? findVersion({ plans, sessionId, shared, versions: await readOwnVersions(itemId) })
          : null,
      seen,
      shared,
      // A class that was taught waits for nothing, and neither does one with no plans of ours.
      wait:
        seen.state === "taught" || !hasLessons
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

/** The latest version of theirs that fits this class: made from a plan for the same age, in the same language. */
function findVersion({
  plans,
  sessionId,
  shared,
  versions,
}: {
  plans: readonly SharedPlan[];
  /** The plan on the page, whose own copy isn't another version of it. */
  sessionId: string;
  shared: SharedPlan;
  versions: readonly OwnVersion[];
}): PlanPage["own"] {
  const found = versions.find((version) => {
    const from = plans.find(({ id }) => id === version.planId);

    return (
      version.sessionId !== sessionId &&
      from?.language === shared.language &&
      from.stage === shared.stage
    );
  });

  return found ? { className: found.className, versionId: found.sessionId } : null;
}
