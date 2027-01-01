import "server-only";
import { type CurriculumTextUse } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { type ReadsOf } from "../access/in-schools";
import { readSharedLibrary } from "../access/shared-library";
import { showCurriculumItem } from "../curricula/curriculum";
import { STAGES, isOldEnough } from "../work/old-enough";
import {
  type Credit,
  type LibraryItem,
  type ListedItem,
  type NamedItem,
  type PicturedItem,
  type SharedPlan,
} from "./library-contract";
import { IS_READY, planChecksSchema, planContentSchema } from "./plan-content";
import { pictureTopics } from "./topic-pictures";

const TEXT_USE = { ownWords: "own-words", show: "show", thisSchool: "this-school" } as const;

export const NAMED_BY = {
  columns: { credit: true, license: true, source: true, textUse: true },
} as const;

const ITEM_SELECT = {
  columns: {
    code: true,
    gradeKeys: true,
    id: true,
    isTeachable: true,
    isWriting: true,
    picture: true,
    shortTitle: true,
    subjectKeys: true,
    text: true,
  },
  with: {
    framework: {
      columns: {
        credit: true,
        isExam: true,
        language: true,
        license: true,
        name: true,
        publisherId: true,
        schoolId: true,
        source: true,
        textUse: true,
      },
    },
    parent: { columns: { shortTitle: true, text: true } },
  },
} as const;

type ItemRow = {
  code: string | null;
  framework: {
    credit: string | null;
    isExam: boolean;
    language: string;
    license: string | null;
    name: string;
    publisherId: string;
    schoolId: string;
    source: string | null;
    textUse: CurriculumTextUse;
  };
  gradeKeys: string[];
  id: string;
  isTeachable: boolean;
  isWriting: boolean;
  parent: { shortTitle: string | null; text: string } | null;
  picture: string | null;
  shortTitle: string | null;
  subjectKeys: string[];
  text: string;
};

/** What an item is called, and what of it may be shown. */
function toShown({
  code,
  framework,
  shortTitle,
  text,
}: Pick<ItemRow, "code" | "shortTitle" | "text"> & {
  framework: Pick<ItemRow["framework"], "source" | "textUse">;
}) {
  return showCurriculumItem({
    framework: { source: framework.source, textUse: TEXT_USE[framework.textUse] },
    item: { code, shortTitle, text },
  });
}

function toCredit({ credit, license }: Pick<ItemRow["framework"], "credit" | "license">) {
  return credit ? { license, words: credit } : null;
}

export function toLibraryItem(row: ItemRow): LibraryItem {
  const { framework, gradeKeys, id, isTeachable, isWriting, parent, subjectKeys } = row;

  return {
    ...toShown(row),
    credit: toCredit(framework),
    curriculum: framework.publisherId,
    framework: framework.name,
    gradeKeys,
    heading: parent && (toShown({ ...parent, code: null, framework }).title || null),
    id,
    isExam: framework.isExam,
    isOffered: isTeachable || framework.isExam,
    isShared: framework.schoolId === SHARED_LIBRARY,
    isWriting,
    language: framework.language,
    // Its own reader adds it: a school's own topic has no lesson of everyone's.
    picture: null,
    subjectKeys,
  };
}

type ItemsDb = ReadsOf<"curriculumItems">;
type PlansDb = ReadsOf<"teachingPlans">;

export function findLibraryItem(
  tables: { curriculumItems: Pick<ItemsDb["query"]["curriculumItems"], "findFirst"> },
  itemId: string,
) {
  // One that's not asked anymore too: a class planned on it still reads what it was.
  return tables.curriculumItems
    .findFirst({ ...ITEM_SELECT, where: { id: itemId } })
    .then((row) => row ?? null);
}

/** The credit a line that names an item owes: only when it's in the publisher's words, and not our title or a code. */
export function getTitleCredit(
  row: Pick<ItemRow, "code" | "shortTitle" | "text"> & {
    framework: Pick<ItemRow["framework"], keyof (typeof NAMED_BY)["columns"]>;
  },
): Credit | null {
  const { framework, shortTitle } = row;
  return shortTitle === null && framework.textUse !== "ownWords" ? toCredit(framework) : null;
}

/** An item's row as every list names it, with the credit its words owe there. */
export function nameItem({
  id,
  ...row
}: Parameters<typeof getTitleCredit>[0] & { id: string }): NamedItem & { credit: Credit | null } {
  return { code: row.code, credit: getTitleCredit(row), id, title: toShown(row).title };
}

/** One of everyone's items. Null for a school's own, which only its people may read. */
export async function getSharedItem(itemId: string): Promise<LibraryItem | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const row = await readSharedLibrary((db) => findLibraryItem(db.query, itemId));
  const [item = null] = await pictureTopics(row ? [toLibraryItem(row)] : []);
  return item;
}

export type GradeItems = { curriculum: string; gradeKey: string; subjectKey: string };

/** What one subject asks of a grade, in the curriculum's own order. */
function findGradeItems(db: ItemsDb, { curriculum, gradeKey, subjectKey }: GradeItems) {
  return db.query.curriculumItems.findMany({
    columns: {
      code: true,
      id: true,
      isWriting: true,
      parentId: true,
      shortTitle: true,
      text: true,
    },
    orderBy: { position: "asc" },
    where: {
      framework: { publisherId: curriculum },
      gradeKeys: { arrayContains: [gradeKey] },
      isTeachable: true,
      subjectKeys: { arrayContains: [subjectKey] },
    },
    with: { framework: NAMED_BY, skills: { columns: { skillId: true } } },
  });
}

function toListedItems({
  rows,
  writtenIds,
}: {
  rows: Awaited<ReturnType<typeof findGradeItems>>;
  writtenIds: ReadonlySet<string>;
}): Omit<ListedItem, "picture">[] {
  // A standard whose parts are taught one by one is taught through them.
  const split = new Set(rows.map(({ parentId }) => parentId));

  return rows
    .filter(({ id }) => !split.has(id))
    .map(({ skills, ...row }) => ({
      code: row.code,
      credit: getTitleCredit(row),
      id: row.id,
      isWriting: row.isWriting,
      isWritten: writtenIds.has(row.id),
      skillIds: skills.map(({ skillId }) => skillId),
      title: toShown(row).title,
    }));
}

async function listWritten(db: PlansDb, itemIds: string[]): Promise<Set<string>> {
  if (itemIds.length === 0) {
    return new Set();
  }

  const plans = await db.query.teachingPlans.findMany({
    columns: { itemIds: true },
    where: { ...IS_READY, itemIds: { arrayOverlaps: itemIds }, schoolId: SHARED_LIBRARY },
  });

  return new Set(plans.flatMap((plan) => plan.itemIds));
}

export async function listGradeItems(grade: GradeItems): Promise<ListedItem[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const items = await readSharedLibrary(async (db) => {
    const rows = await findGradeItems(db, grade);

    const writtenIds = await listWritten(
      db,
      rows.map(({ id }) => id),
    );

    return toListedItems({ rows, writtenIds });
  });

  return pictureTopics(items);
}

export async function listPlanAudiences(itemIds: string[]) {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  return itemIds.length === 0
    ? []
    : readSharedLibrary((db) =>
        db.query.teachingPlans.findMany({
          columns: { itemIds: true, language: true, stage: true },
          where: { ...IS_READY, itemIds: { arrayOverlaps: itemIds }, schoolId: SHARED_LIBRARY },
        }),
      );
}

/** Which of these somebody can already teach from. Pass them in order, so one list asks once. */
export async function listWrittenItems(itemIds: string[]): Promise<string[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  return itemIds.length === 0
    ? []
    : [...(await readSharedLibrary((db) => listWritten(db, itemIds)))];
}

type NamedRow = Parameters<typeof toShown>[0] & { id: string };

export function toItemName(row: NamedRow): NamedItem {
  return { code: row.code, id: row.id, title: toShown(row).title };
}

/** What stands for each of these in a list. */
export async function listItemNames(itemIds: string[]): Promise<PicturedItem[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  if (itemIds.length === 0) {
    return [];
  }

  const rows = await readSharedLibrary((db) =>
    db.query.curriculumItems.findMany({
      columns: { code: true, id: true, shortTitle: true, text: true },
      where: { id: { in: itemIds } },
      with: { framework: { columns: { source: true, textUse: true } } },
    }),
  );

  return pictureTopics(rows.map((row) => toItemName(row)));
}

type PlanRow = {
  checks: unknown;
  content: unknown;
  id: string;
  itemIds: string[];
  language: string;
  stage: ContentStage | null;
  version: number;
};

const PLAN_SELECT = {
  columns: {
    checks: true,
    content: true,
    id: true,
    itemIds: true,
    language: true,
    stage: true,
    version: true,
  },
} as const;

function toSharedPlan({ checks, content, ...plan }: PlanRow): SharedPlan {
  return {
    ...plan,
    content: planContentSchema.parse(content),
    corrects: planChecksSchema.parse(checks).corrects,
  };
}

/** A plan at the version somebody saved, which never changes. */
export async function getSharedPlan(planId: string): Promise<SharedPlan | null> {
  "use cache";
  cacheLife("catalog");

  const row = await readSharedLibrary((db) =>
    db.query.teachingPlans
      .findFirst({ ...PLAN_SELECT, where: { ...IS_READY, id: planId, schoolId: SHARED_LIBRARY } })
      .then((plan) => plan ?? null),
  );

  return row && toSharedPlan(row);
}

/** The same inside a school's own transaction, which sees everyone's plans too. */
export async function findItemPlans(db: PlansDb, itemId: string): Promise<SharedPlan[]> {
  const rows = await db.query.teachingPlans.findMany({
    ...PLAN_SELECT,
    orderBy: { version: "desc" },
    where: { ...IS_READY, itemIds: { arrayContains: [itemId] }, schoolId: SHARED_LIBRARY },
  });

  return rows.map((row) => toSharedPlan(row));
}

/** Every version of every plan for one item, the newest first. */
export async function listItemPlans(itemId: string): Promise<SharedPlan[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  return readSharedLibrary((db) => findItemPlans(db, itemId));
}

/** The newest these students are old enough for, in the class's language: their own age's first. */
export function pickPlan<Plan extends Pick<SharedPlan, "language" | "stage">>({
  age,
  language,
  plans,
}: {
  age: number | null;
  language: string;
  plans: readonly Plan[];
}): Plan | null {
  const fits = plans.filter((plan) => plan.language === language);

  // Someone with no class, such as a principal looking around, sees whatever there is.
  const stages = age === null ? STAGES : STAGES.filter((stage) => isOldEnough({ age, stage }));

  return stages.flatMap((stage) => fits.find((plan) => plan.stage === stage) ?? [])[0] ?? null;
}
