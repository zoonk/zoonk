import "server-only";
import { type CurriculumTextUse } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { type SchoolsDb } from "../access/in-schools";
import { readSharedLibrary } from "../access/shared-library";
import { showCurriculumItem } from "../curricula/curriculum";
import { STAGES, isOldEnough } from "../work/old-enough";
import { type PlanContent, READY_PLAN, planChecksSchema, planContentSchema } from "./plan-content";

const TEXT_USE = { ownWords: "own-words", show: "show", thisSchool: "this-school" } as const;

const ITEM_SELECT = {
  code: true,
  framework: {
    select: {
      credit: true,
      language: true,
      license: true,
      name: true,
      publisherId: true,
      schoolId: true,
      source: true,
      textUse: true,
    },
  },
  gradeKeys: true,
  id: true,
  parent: { select: { shortTitle: true, text: true } },
  shortTitle: true,
  subjectKeys: true,
  text: true,
} as const;

type ItemRow = {
  code: string | null;
  framework: {
    credit: string | null;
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
  parent: { shortTitle: string | null; text: string } | null;
  shortTitle: string | null;
  subjectKeys: string[];
  text: string;
};

/** An item as a list names it. */
export type NamedItem = { code: string | null; id: string; title: string };

export type LibraryItem = NamedItem & {
  /** The line its license asks for wherever the text is shown, and where that license is. */
  credit: { license: string | null; words: string } | null;
  curriculum: string;
  framework: string;
  gradeKeys: string[];
  /** What it sits under, for a curriculum with no codes. Null when we may not show it. */
  heading: string | null;
  /** False for a curriculum the school brought itself. */
  isShared: boolean;
  language: string;
  link: string | null;
  subjectKeys: string[];
  /** The publisher's own words, where their license lets us show them. */
  text: string | null;
};

/** What stands for an item in one line: our short title, or its text, or its code when we may not show that. */
function toShown({
  code,
  framework,
  shortTitle,
  text,
}: Pick<ItemRow, "code" | "shortTitle" | "text"> & {
  framework: Pick<ItemRow["framework"], "source" | "textUse">;
}) {
  const shown = showCurriculumItem({
    framework: { source: framework.source, textUse: TEXT_USE[framework.textUse] },
    item: { code, shortTitle, text },
  });

  return { ...shown, title: shown.title ?? shown.text ?? code ?? "" };
}

export function toLibraryItem(row: ItemRow): LibraryItem {
  const { framework, gradeKeys, id, parent, subjectKeys } = row;

  return {
    ...toShown(row),
    credit: framework.credit ? { license: framework.license, words: framework.credit } : null,
    curriculum: framework.publisherId,
    framework: framework.name,
    gradeKeys,
    heading: parent && (toShown({ ...parent, code: null, framework }).title || null),
    id,
    isShared: framework.schoolId === SHARED_LIBRARY,
    language: framework.language,
    subjectKeys,
  };
}

export function findLibraryItem(
  db: { curriculumItem: Pick<SchoolsDb["curriculumItem"], "findFirst"> },
  itemId: string,
) {
  return db.curriculumItem.findFirst({
    select: ITEM_SELECT,
    where: { id: itemId, isTeachable: true },
  });
}

/** One of everyone's items. Null for a school's own, which only its people may read. */
export async function getSharedItem(itemId: string): Promise<LibraryItem | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const row = await readSharedLibrary((db) => findLibraryItem(db, itemId));
  return row && toLibraryItem(row);
}

export type ListedItem = NamedItem & {
  /** Whether a class can be given from it now. */
  isWritten: boolean;
  skillIds: string[];
};

export type GradeItems = { curriculum: string; gradeKey: string; subjectKey: string };

/** What one subject asks of a grade, in the curriculum's own order. */
function findGradeItems(
  db: Pick<SchoolsDb, "curriculumItem">,
  { curriculum, gradeKey, subjectKey }: GradeItems,
) {
  return db.curriculumItem.findMany({
    orderBy: { position: "asc" },
    select: {
      code: true,
      framework: { select: { source: true, textUse: true } },
      id: true,
      parentId: true,
      shortTitle: true,
      skills: { select: { skillId: true } },
      text: true,
    },
    where: {
      framework: { publisherId: curriculum },
      gradeKeys: { has: gradeKey },
      isTeachable: true,
      subjectKeys: { has: subjectKey },
    },
  });
}

function toListedItems({
  rows,
  writtenIds,
}: {
  rows: Awaited<ReturnType<typeof findGradeItems>>;
  writtenIds: ReadonlySet<string>;
}): ListedItem[] {
  // A standard whose parts are taught one by one is taught through them.
  const split = new Set(rows.map(({ parentId }) => parentId));

  return rows
    .filter(({ id }) => !split.has(id))
    .map(({ skills, ...row }) => ({
      code: row.code,
      id: row.id,
      isWritten: writtenIds.has(row.id),
      skillIds: skills.map(({ skillId }) => skillId),
      title: toShown(row).title,
    }));
}

async function listWritten(
  db: Pick<SchoolsDb, "teachingPlan">,
  itemIds: string[],
): Promise<Set<string>> {
  const plans = await db.teachingPlan.findMany({
    select: { itemIds: true },
    where: { ...READY_PLAN, itemIds: { hasSome: itemIds }, schoolId: SHARED_LIBRARY },
  });

  return new Set(plans.flatMap((plan) => plan.itemIds));
}

export async function listGradeItems(grade: GradeItems): Promise<ListedItem[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  return readSharedLibrary(async (db) => {
    const rows = await findGradeItems(db, grade);

    const writtenIds = await listWritten(
      db,
      rows.map(({ id }) => id),
    );

    return toListedItems({ rows, writtenIds });
  });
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

/** What stands for each of these in a list. */
export async function listItemNames(itemIds: string[]): Promise<NamedItem[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  if (itemIds.length === 0) {
    return [];
  }

  const rows = await readSharedLibrary((db) =>
    db.curriculumItem.findMany({
      select: {
        code: true,
        framework: { select: { source: true, textUse: true } },
        id: true,
        shortTitle: true,
        text: true,
      },
      where: { id: { in: itemIds } },
    }),
  );

  return rows.map((row) => ({ code: row.code, id: row.id, title: toShown(row).title }));
}

/** One version of a plan, as it was written. */
export type SharedPlan = {
  content: PlanContent;
  /** The words a mistake was put right with, when that's all this version changed. */
  corrects: { from: string; to: string }[];
  id: string;
  itemIds: string[];
  language: string;
  stage: ContentStage | null;
  version: number;
};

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
  checks: true,
  content: true,
  id: true,
  itemIds: true,
  language: true,
  stage: true,
  version: true,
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
    db.teachingPlan.findFirst({
      select: PLAN_SELECT,
      where: { ...READY_PLAN, id: planId, schoolId: SHARED_LIBRARY },
    }),
  );

  return row && toSharedPlan(row);
}

/** Every version of every plan for one item, the newest first. */
export async function listItemPlans(itemId: string): Promise<SharedPlan[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const rows = await readSharedLibrary((db) =>
    db.teachingPlan.findMany({
      orderBy: { version: "desc" },
      select: PLAN_SELECT,
      where: { ...READY_PLAN, itemIds: { has: itemId }, schoolId: SHARED_LIBRARY },
    }),
  );

  return rows.map((row) => toSharedPlan(row));
}

/** The newest plan these students are old enough for, in the class's language: their own age's first. */
export function pickPlan({
  age,
  language,
  plans,
}: {
  age: number | null;
  language: string;
  plans: readonly SharedPlan[];
}): SharedPlan | null {
  const fits = plans.filter((plan) => plan.language === language);

  // Someone with no class, such as a principal looking around, sees whatever there is.
  const stages = age === null ? STAGES : STAGES.filter((stage) => isOldEnough({ age, stage }));

  return stages.flatMap((stage) => fits.find((plan) => plan.stage === stage) ?? [])[0] ?? null;
}
