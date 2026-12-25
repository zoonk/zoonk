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
import { followsItem, readLibraryItem } from "../library/teaching-tracks";
import { type PlanChanges, comparePlans } from "./compare-plans";
import { listTeaching } from "./list-teaching";
import { type NewerPlan, findNewer } from "./newer-plan";
import { type ClassContent, toClassContent, toOwnClass } from "./own-plan";
import { type OwnVersion, listOwnVersions } from "./own-versions";
import { type PlanClass, type SeenPlan, seeClassToPlan, seePlan } from "./see-plan";
import { findFreeTime, getTeachingLanguage } from "./teaching-days";

const DAYS_AHEAD = 21;

export type PlanPage = {
  changes: PlanChanges | null;
  content: ClassContent | null;
  item: LibraryItem;
  lessons: WrittenLesson[];
  /** Each time's other plan, by its item. */
  names: Record<string, string>;
  newer: NewerPlan | null;
  /** How they changed this same class before, for another one of theirs. */
  own: { className: string; isUsed: boolean; versionId: string } | null;
  /** The same class written in the languages some of its students read at home. */
  otherLanguages: { language: string; planId: string }[];
  shared: SharedPlan | null;
  /** Null when there's a class to give. */
  wait: ItemWait | null;
};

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

/** A class of theirs that could have the same plan next. */
export type NextClass = {
  className: string;
  classSubjectId: string;
  /** Null for the whole class. */
  gradeKey: string | null;
  /** The version they made, when this plan is one. */
  versionId: string | null;
};

async function listVersions(itemId: string): Promise<OwnVersion[]> {
  const answer = await askSchool(listOwnVersions, { itemId });
  return answer.status === "ready" ? answer.data.versions : [];
}

/** Whichever of their other classes needs this item and is free first, at any of their schools. */
async function findNextClass({
  item,
  seen: { class: schoolClass, id, isMine, own },
}: {
  item: LibraryItem;
  seen: SeenPlan;
}): Promise<NextClass | null> {
  if (!isMine) {
    return null;
  }

  const [teaching, versions] = await Promise.all([
    askSchool(listTeaching, { range: { days: DAYS_AHEAD, kind: "ahead" } }),
    own ? listVersions(item.id) : [],
  ]);

  const [next] = (teaching.status === "ready" ? teaching.data.tracks : [])
    .flatMap((track) => {
      const time = findFreeTime(track);

      const hasIt = track.planned.some(({ itemIds, taughtItemIds }) =>
        [...itemIds, ...taughtItemIds].includes(item.id),
      );

      const isOther = track.classSubjectId !== schoolClass.classSubjectId;
      return time && isOther && !hasIt && followsItem(item, track) ? [{ time, track }] : [];
    })
    .toSorted((a, b) => a.time.day.localeCompare(b.time.day));

  return next
    ? {
        className: next.track.className,
        classSubjectId: next.track.classSubjectId,
        gradeKey: next.track.isOneOfSeveral ? next.track.gradeKey : null,
        versionId: versions.some(({ sessionId }) => sessionId === id) ? id : null,
      }
    : null;
}

/** One planned class with everything its page shows. */
export async function getPlan({
  sessionId,
}: {
  sessionId: string;
}): Promise<SchoolAnswer<PlanPage & { next: NextClass | null; seen: SeenPlan }>> {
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
      next: await findNextClass({ item: item.data, seen }),
      otherLanguages: listOtherLanguages({ plans, shared }),
      own: null,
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

/** The latest version of theirs that fits a class: made from a plan for the same age, in the same language. */
function findVersion({
  plans,
  shared,
  versionId,
  versions,
}: {
  plans: readonly SharedPlan[];
  shared: SharedPlan | null;
  /** The one they chose. */
  versionId: string | undefined;
  versions: readonly OwnVersion[];
}) {
  const fits = versions.flatMap((version) => {
    const from = plans.find(({ id }) => id === version.planId);

    return from && from.language === shared?.language && from.stage === shared.stage
      ? [{ from, version }]
      : [];
  });

  return fits.find(({ version }) => version.sessionId === versionId) ?? fits[0] ?? null;
}

/** A class somebody is about to plan on an item, before anything is saved. */
export async function getPlanDraft({
  classSubjectId,
  gradeKey,
  itemId,
  versionId,
}: {
  classSubjectId: string;
  gradeKey: string | null;
  itemId: string;
  /** Starts from how they changed it for this other class of theirs. */
  versionId?: string;
}): Promise<SchoolAnswer<PlanPage & { class: PlanClass }>> {
  "use cache: private";

  const found = await askSchool(seeClassToPlan, { classSubjectId, gradeKey });

  if (found.status !== "ready") {
    return found;
  }

  const [item, plans, lessons, versions] = await Promise.all([
    readLibraryItem({ itemId, schoolId: found.data.school.id }),
    listItemPlans(itemId),
    listItemLessons(itemId),
    listVersions(itemId),
  ]);

  if (item.status !== "ready") {
    return item;
  }

  const schoolClass = found.data;
  const latest = pickFor({ plans, schoolClass });
  const own = findVersion({ plans, shared: latest, versionId, versions });
  const isUsed = own !== null && own.version.sessionId === versionId;
  const shared = isUsed ? own.from : latest;

  return {
    data: {
      changes: null,
      class: schoolClass,
      content:
        shared &&
        toClassContent({ content: shared.content, own: isUsed ? own.version.content : null }),
      item: item.data,
      lessons,
      names: await nameItems(schoolClass.times.map((time) => time.itemId)),
      newer: null,
      otherLanguages: listOtherLanguages({ plans, shared }),
      own: own && { className: own.version.className, isUsed, versionId: own.version.sessionId },
      shared,
      wait: await readWait({ isAsked: false, item: item.data, schoolClass, shared }),
    },
    status: "ready",
  };
}
