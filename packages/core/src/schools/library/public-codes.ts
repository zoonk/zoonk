import "server-only";
import { asc, matching, tables } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { type SupportedLocale, getContentLocale } from "@zoonk/utils/locale";
import { toSlug } from "@zoonk/utils/string";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { type WrittenLesson } from "../../library/lessons/list-written-lessons";
import { readSharedLibrary } from "../access/shared-library";
import { listItemLessons } from "./item-lessons";
import { type LibraryItem, type SharedPlan } from "./library-contract";
import { IS_READY, type PlanContent } from "./plan-content";
import { getSharedItem, listGradeItems, listItemPlans, pickPlan } from "./shared-items";

const ID_TAIL = 6;
const MOST_NEXT = 6;

/** A country's or a state's own part of the address, such as `us-tx`. */
const WORLD = "world";

export type PublicCode = {
  /** The end of its address: its code, or our title for a curriculum with none. */
  code: string;
  itemId: string;
  language: SupportedLocale;
  /** As the place files write it. Null for a curriculum of no country. */
  place: string | null;
  /** The country's part of its address. */
  where: string;
};

/**
 * Every official item somebody wrote a class for, in its curriculum's own language, once its readers let it
 * through. Each has a page anyone can read, and nothing here makes one be written.
 */
export async function listPublicCodes(): Promise<PublicCode[]> {
  "use cache";
  cacheLife("max");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const rows = await readSharedLibrary(async (db) => {
    const { itemIds: ids, itemsKey, language: writtenIn } = tables.teachingPlans;

    const plans = await db
      .selectDistinctOn([itemsKey, writtenIn], { itemIds: ids, language: writtenIn })
      .from(tables.teachingPlans)
      .where(matching.teachingPlans({ ...IS_READY, schoolId: SHARED_LIBRARY }))
      .orderBy(itemsKey, writtenIn);

    const items = await db.query.curriculumItems.findMany({
      columns: { code: true, id: true, shortTitle: true },
      orderBy: (row) => [asc(row.frameworkId), asc(row.position)],
      where: {
        id: { in: plans.flatMap(({ itemIds }) => itemIds) },
        isTeachable: true,
        schoolId: SHARED_LIBRARY,
      },
      with: { framework: { columns: { language: true, place: true } } },
    });

    const written = new Set(
      plans.flatMap(({ itemIds, language }) => itemIds.map((id) => `${id}:${language}`)),
    );

    return items.flatMap(({ code, framework, id, shortTitle }) => {
      const language = getContentLocale(framework.language);
      const name = code ?? shortTitle;

      return language && name && written.has(`${id}:${language}`)
        ? [{ id, language, name, place: framework.place }]
        : [];
    });
  });

  const named = rows.map(({ id, language, name, place }) => ({
    code: toSlug(name.replaceAll(/[.()]+/gu, "-")),
    itemId: id,
    language,
    place,
    where: place?.toLowerCase() ?? WORLD,
  }));

  const same = Map.groupBy(named, ({ code, where }) => `${where}/${code}`);

  // A publisher may use a code twice, and both keep an address of their own.
  return named.map((one) =>
    (same.get(`${one.where}/${one.code}`)?.length ?? 0) > 1
      ? { ...one, code: `${one.code}-${one.itemId.slice(-ID_TAIL)}` }
      : one,
  );
}

export async function findPublicCode({
  code,
  where,
}: {
  code: string;
  where: string;
}): Promise<PublicCode | null> {
  const codes = await listPublicCodes();
  return codes.find((one) => one.where === where && one.code === code) ?? null;
}

type Check = PlanContent["check"][number];
type Exercise = PlanContent["worksheet"]["exercises"][number];

/** A class as its public page has it. */
export type PublicPlan = {
  content: Pick<PlanContent, "icons" | "minutes" | "sources"> & {
    check: (Pick<Check, "board" | "figure" | "question"> & {
      options: Pick<Check["options"][number], "text">[];
    })[];
    plan: Pick<PlanContent["plan"], "activity"> & {
      steps: Pick<PlanContent["plan"]["steps"][number], "kind" | "minutes">[];
    };
    worksheet: { exercises: Pick<Exercise, "figure" | "items" | "room" | "text">[]; title: string };
  };
  language: string;
};

/** Students search for a code too, so no key of the check or the worksheet ever leaves here. */
function withoutAnswers({ content, language }: SharedPlan): PublicPlan {
  const { check, icons, minutes, plan, sources, worksheet } = content;

  return {
    content: {
      check: check.map(({ board, figure, options, question }) => ({
        board,
        figure,
        options: options.map(({ text }) => ({ text })),
        question,
      })),
      icons,
      minutes,
      plan: {
        activity: plan.activity,
        steps: plan.steps.map((step) => ({ kind: step.kind, minutes: step.minutes })),
      },
      sources,
      worksheet: {
        exercises: worksheet.exercises.map(({ figure, items, room, text }) => ({
          figure,
          items,
          room,
          text,
        })),
        title: worksheet.title,
      },
    },
    language,
  };
}

export type PublicCodePage = {
  item: LibraryItem;
  lessons: WrittenLesson[];
  /** The written ones that come after it in its grade, in the curriculum's order. */
  next: { code: string | null; path: Pick<PublicCode, "code" | "where">; title: string }[];
  plan: PublicPlan;
};

/** What anyone may read of a code: the same as whoever teaches it, without a class or the answers. */
export async function getPublicCodePage({
  itemId,
  language,
}: Pick<PublicCode, "itemId" | "language">): Promise<PublicCodePage | null> {
  "use cache";
  cacheLife("max");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const [item, lessons, plans, codes] = await Promise.all([
    getSharedItem(itemId),
    listItemLessons({ itemId, language }),
    listItemPlans(itemId),
    listPublicCodes(),
  ]);

  const plan = pickPlan({ age: null, language, plans });
  const [gradeKey] = item?.gradeKeys ?? [];
  const [subjectKey] = item?.subjectKeys ?? [];

  if (!item || !plan) {
    return null;
  }

  const inGrade =
    gradeKey && subjectKey
      ? await listGradeItems({ curriculum: item.curriculum, gradeKey, subjectKey })
      : [];

  const byItem = new Map(codes.map((one) => [one.itemId, one]));
  const at = inGrade.findIndex(({ id }) => id === itemId);

  return {
    item,
    lessons,
    next: inGrade
      .slice(at + 1)
      .flatMap(({ code, id, title }) => {
        const found = byItem.get(id);
        return found ? [{ code, path: { code: found.code, where: found.where }, title }] : [];
      })
      .slice(0, MOST_NEXT),
    plan: withoutAnswers(plan),
  };
}
