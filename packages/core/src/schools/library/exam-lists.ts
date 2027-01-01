import "server-only";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { readSharedLibrary } from "../access/shared-library";
import { CURRICULA_TAG } from "../curricula/shared-curricula";
import { type PicturedItem } from "./library-contract";
import { NAMED_BY, nameItem } from "./shared-items";
import { pictureTopics } from "./topic-pictures";

type LibraryDb = Parameters<Parameters<typeof readSharedLibrary>[0]>[0];

const NAMED_ROW = {
  columns: { code: true, id: true, shortTitle: true, text: true },
  with: { framework: NAMED_BY },
} as const;

/** The curriculum's items these ids are, as an exam's codes name them. */
function readCovered(db: LibraryDb, publisherIds: string[]) {
  return db.query.curriculumItems.findMany({
    columns: { ...NAMED_ROW.columns, gradeKeys: true, publisherId: true },
    where: {
      framework: { isExam: false },
      publisherId: { in: [...new Set(publisherIds)] },
      schoolId: SHARED_LIBRARY,
    },
    with: { ...NAMED_ROW.with, skills: { columns: { skillId: true } } },
  });
}

type Named = ReturnType<typeof nameItem>;

/** An official code with the skills its questions are on. */
export type CodedSkills = Named & { skillIds: string[] };

type ExamList = {
  /** By the publisher's id. */
  framework: string;
  gradeKey: string;
  subjectKey: string;
};

/** Everything an exam asks one grade in one subject, in its own order, with the skills its codes lead to. */
export function readExamAsks({
  framework,
  gradeKey,
  subjectKey,
}: ExamList): Promise<(CodedSkills & { topic: string | null })[]> {
  return readSharedLibrary(async (db) => {
    const asks = await db.query.curriculumItems.findMany({
      columns: { ...NAMED_ROW.columns, covers: true, parentId: true },
      orderBy: { position: "asc" },
      where: {
        code: { isNotNull: true },
        framework: { isExam: true, publisherId: framework },
        gradeKeys: { arrayContains: [gradeKey] },
        schoolId: SHARED_LIBRARY,
        subjectKeys: { arrayContains: [subjectKey] },
      },
      with: NAMED_ROW.with,
    });

    const covered = await readCovered(
      db,
      asks.flatMap(({ covers }) => covers),
    );

    return asks.map(({ covers, parentId, ...ask }) => {
      const own = covered.filter(({ publisherId }) => covers.includes(publisherId));

      return {
        ...nameItem(ask),
        skillIds: [...new Set(own.flatMap(({ skills }) => skills.map(({ skillId }) => skillId)))],
        topic: parentId,
      };
    });
  });
}

export async function listExamAsks(list: ExamList) {
  "use cache";
  cacheLife("catalog");
  cacheTag(CURRICULA_TAG, SCHOOL_LIBRARY_CACHE_TAG);

  return readExamAsks(list);
}

/** The curriculum's items one code of an exam asks about, the latest grade first: what's nearest the exam. */
export async function listCovered(
  itemId: string,
): Promise<(Named & PicturedItem & { gradeKeys: string[] })[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CURRICULA_TAG, SCHOOL_LIBRARY_CACHE_TAG);

  const topics = await readSharedLibrary(async (db) => {
    const ask = await db.query.curriculumItems.findFirst({
      columns: { covers: true },
      where: { id: itemId, schoolId: SHARED_LIBRARY },
    });

    const covers = ask?.covers ?? [];
    const rows = await readCovered(db, covers);

    return covers
      .toReversed()
      .flatMap((id) => rows.find(({ publisherId }) => publisherId === id) ?? [])
      .map(({ gradeKeys, ...row }) => ({ ...nameItem(row), gradeKeys }));
  });

  return pictureTopics(topics);
}

/**
 * The skills behind official codes, by item: its own, or for a code of an exam's list, those of the topics it
 * asks about. Pass them in order, so one page asks once.
 */
export async function listSkillsBehind(
  itemIds: string[],
): Promise<{ itemId: string; skillIds: string[] }[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CURRICULA_TAG, SCHOOL_LIBRARY_CACHE_TAG);

  if (itemIds.length === 0) {
    return [];
  }

  return readSharedLibrary(async (db) => {
    const items = await db.query.curriculumItems.findMany({
      columns: { covers: true, id: true },
      where: { id: { in: itemIds }, schoolId: SHARED_LIBRARY },
      with: { skills: { columns: { skillId: true } } },
    });

    const covered = await readCovered(
      db,
      items.flatMap(({ covers }) => covers),
    );

    return items.map(({ covers, id, skills }) => {
      const topics = covered.filter(({ publisherId }) => covers.includes(publisherId));
      const links = [...skills, ...topics.flatMap((topic) => topic.skills)];
      return { itemId: id, skillIds: [...new Set(links.map(({ skillId }) => skillId))] };
    });
  });
}

/** Which of a curriculum's items these skills are, in its own order. Pass them in order, so one page asks once. */
export async function listItemsOfSkills({
  framework,
  skillIds,
}: {
  framework: string;
  skillIds: string[];
}): Promise<(CodedSkills & { gradeKeys: string[] })[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CURRICULA_TAG, SCHOOL_LIBRARY_CACHE_TAG);

  const rows = await readSharedLibrary((db) =>
    db.query.curriculumItems.findMany({
      columns: { ...NAMED_ROW.columns, gradeKeys: true },
      orderBy: { position: "asc" },
      where: {
        framework: { isExam: false, publisherId: framework },
        schoolId: SHARED_LIBRARY,
        skills: { skillId: { in: skillIds } },
      },
      with: { ...NAMED_ROW.with, skills: { columns: { skillId: true } } },
    }),
  );

  return rows.map(({ gradeKeys, skills, ...row }) => ({
    ...nameItem(row),
    gradeKeys,
    skillIds: skills.map(({ skillId }) => skillId),
  }));
}
