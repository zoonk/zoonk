import "server-only";
import { type CurriculumTextUse } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { readSharedLibrary } from "../access/shared-library";
import { CURRICULA_TAG } from "./shared-curricula";

type LibraryDb = Parameters<Parameters<typeof readSharedLibrary>[0]>[0];

export type ExamAsk = {
  /** The curriculum's items it asks about, by the publisher's ids. */
  covers: string[];
  code: string;
  id: string;
  skillIds: string[];
  title: string;
  topic: string | null;
};

type ExamPlace = { framework: string; gradeKey: string; subjectKey: string };

/** Everything an exam asks one grade in one subject, in its own order, with the skills its codes lead to. */
export async function listExamAsks({
  framework,
  gradeKey,
  subjectKey,
}: ExamPlace): Promise<ExamAsk[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CURRICULA_TAG, SCHOOL_LIBRARY_CACHE_TAG);

  return readSharedLibrary(async (db) => {
    const asks = await db.curriculumItem.findMany({
      orderBy: { position: "asc" },
      where: {
        code: { not: null },
        framework: { isExam: true, publisherId: framework },
        gradeKeys: { has: gradeKey },
        schoolId: SHARED_LIBRARY,
        subjectKeys: { has: subjectKey },
      },
    });

    const covered = await readCovered(
      db,
      asks.flatMap(({ covers }) => covers),
    );

    return asks.map(({ code, covers, id, parentId, shortTitle, text }) => ({
      code: code ?? "",
      covers,
      id,
      skillIds: [
        ...new Set(
          covered
            .filter(({ publisherId }) => covers.includes(publisherId))
            .flatMap(({ skills }) => skills.map(({ skillId }) => skillId)),
        ),
      ],
      title: shortTitle ?? text,
      topic: parentId,
    }));
  });
}

export type CoveredItem = { code: string | null; gradeKeys: string[]; id: string; title: string };

/** The curriculum's items one code of an exam asks about, the latest grade first: what's nearest the exam. */
export async function listCovered(itemId: string): Promise<CoveredItem[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CURRICULA_TAG, SCHOOL_LIBRARY_CACHE_TAG);

  return readSharedLibrary(async (db) => {
    const ask = await db.curriculumItem.findFirst({
      select: { covers: true },
      where: { id: itemId, schoolId: SHARED_LIBRARY },
    });

    const rows = await readCovered(db, ask?.covers ?? []);

    return (ask?.covers ?? [])
      .toReversed()
      .flatMap((id) => rows.find(({ publisherId }) => publisherId === id) ?? [])
      .map(({ code, framework: { textUse }, gradeKeys, id, shortTitle, text }) => ({
        code,
        gradeKeys,
        id,
        title: toTitle({ code, shortTitle, text, textUse }),
      }));
  });
}

export type CodedSkill = { code: string | null; id: string; skillIds: string[]; title: string };

/** Which of a curriculum's items these skills are, in its own order. Pass them in order, so one page asks once. */
export async function listItemsOfSkills({
  framework,
  skillIds,
}: {
  framework: string;
  skillIds: string[];
}): Promise<CodedSkill[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CURRICULA_TAG, SCHOOL_LIBRARY_CACHE_TAG);

  const rows = await readSharedLibrary((db) =>
    db.curriculumItem.findMany({
      orderBy: { position: "asc" },
      select: {
        code: true,
        framework: { select: { textUse: true } },
        id: true,
        shortTitle: true,
        skills: { select: { skillId: true } },
        text: true,
      },
      where: {
        framework: { isExam: false, publisherId: framework },
        schoolId: SHARED_LIBRARY,
        skills: { some: { skillId: { in: skillIds } } },
      },
    }),
  );

  return rows.map(({ code, framework: { textUse }, id, shortTitle, skills, text }) => ({
    code,
    id,
    skillIds: skills.map(({ skillId }) => skillId),
    title: toTitle({ code, shortTitle, text, textUse }),
  }));
}

function toTitle({
  code,
  shortTitle,
  text,
  textUse,
}: {
  code: string | null;
  shortTitle: string | null;
  text: string;
  textUse: CurriculumTextUse;
}): string {
  return shortTitle ?? (textUse === "ownWords" ? (code ?? "") : text);
}

function readCovered(db: LibraryDb, publisherIds: string[]) {
  return db.curriculumItem.findMany({
    select: {
      code: true,
      framework: { select: { textUse: true } },
      gradeKeys: true,
      id: true,
      publisherId: true,
      shortTitle: true,
      skills: { select: { skillId: true } },
      text: true,
    },
    where: {
      framework: { isExam: false },
      publisherId: { in: [...new Set(publisherIds)] },
      schoolId: SHARED_LIBRARY,
    },
  });
}
