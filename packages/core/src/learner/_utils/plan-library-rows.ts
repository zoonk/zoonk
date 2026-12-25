import "server-only";
import { type TransactionClient, asc, db } from "@zoonk/db";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import {
  type LessonSkillRow,
  getChapterTitleRows,
  getLessonHomeChapterRows,
  getLessonSkillRows,
  getSkillLevelRows,
  getSkillPrerequisiteRows,
  toIdKey,
} from "../../library/_utils/shared-rows";
import { readSkillSurvivors } from "../facts/skill-survivors";
import { type ItemSkillRows } from "./goal-plan-projection";
import { loadSkillSurvivors } from "./update-learner-skill";

/** GETs use shared caches; writes use their transaction so they see their own changes. */
export type LibrarySource = "shared" | TransactionClient;

async function loadItemSkillRows({
  chapterIds,
  lessonIds,
  tx = db,
}: {
  chapterIds: readonly string[];
  lessonIds: readonly string[];
  tx?: TransactionClient;
}): Promise<ItemSkillRows> {
  const [lessonSkills, chapterLessons] = await readDatabaseFacts(
    tx,
    () =>
      lessonIds.length === 0
        ? []
        : tx.query.lessonSkills.findMany({
            columns: { lessonId: true, skillId: true },
            orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
            where: { lessonId: { in: [...lessonIds] } },
            with: { lesson: { columns: { homeChapterId: true } } },
          }),
    () =>
      chapterIds.length === 0
        ? []
        : tx.query.chapterLessons.findMany({
            columns: { chapterId: true },
            orderBy: { position: "asc" },
            where: { chapterId: { in: [...chapterIds] } },
            with: {
              lesson: {
                columns: {},
                with: {
                  skills: {
                    columns: { skillId: true },
                    orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
                  },
                },
              },
            },
          }),
  );

  return { chapterLessons, lessonSkills };
}

function toLessonSkills({
  homes,
  rows,
}: {
  homes: readonly { homeChapterId: string | null; id: string }[];
  rows: readonly LessonSkillRow[];
}): ItemSkillRows["lessonSkills"] {
  const homeOf = new Map(homes.map((lesson) => [lesson.id, lesson.homeChapterId]));

  return rows.map((row) => ({
    lesson: { homeChapterId: homeOf.get(row.lessonId) ?? null },
    lessonId: row.lessonId,
    skillId: row.skillId,
  }));
}

/** Read chapter membership fresh because another app can change it without expiring this app's caches. */
async function readSharedItemSkillRows({
  chapterIds,
  lessonIds,
}: {
  chapterIds: readonly string[];
  lessonIds: readonly string[];
}): Promise<ItemSkillRows> {
  const [lessonRows, homes, placements] = await Promise.all([
    getLessonSkillRows(toIdKey(lessonIds)),
    getLessonHomeChapterRows(toIdKey(lessonIds)),
    chapterIds.length === 0
      ? []
      : db.query.chapterLessons.findMany({
          columns: { chapterId: true, lessonId: true },
          orderBy: { position: "asc" },
          where: { chapterId: { in: [...chapterIds] } },
        }),
  ]);

  const placedRows = await getLessonSkillRows(toIdKey(placements.map((row) => row.lessonId)));
  const skillsOf = Map.groupBy(placedRows, (row) => row.lessonId);

  return {
    chapterLessons: placements.map((placement) => ({
      chapterId: placement.chapterId,
      lesson: {
        skills: (skillsOf.get(placement.lessonId) ?? []).map((row) => ({ skillId: row.skillId })),
      },
    })),
    lessonSkills: toLessonSkills({ homes, rows: lessonRows }),
  };
}

export function readItemSkillRows(
  input: { chapterIds: readonly string[]; lessonIds: readonly string[] },
  from: LibrarySource,
): Promise<ItemSkillRows> {
  return from === "shared"
    ? readSharedItemSkillRows(input)
    : loadItemSkillRows({ ...input, tx: from });
}

export async function readSurvivorOf(
  skillIds: readonly string[],
  from: LibrarySource,
): Promise<(skillId: string) => string> {
  if (from !== "shared") {
    return loadSkillSurvivors(skillIds, from);
  }

  const survivors = new Map(await readSkillSurvivors(toIdKey(skillIds)));
  return (skillId) => survivors.get(skillId) ?? skillId;
}

export function readChapterTitles(chapterIds: readonly string[], from: LibrarySource) {
  return from === "shared"
    ? getChapterTitleRows(toIdKey(chapterIds))
    : from.query.chapters.findMany({
        columns: { id: true, title: true },
        where: { id: { in: [...chapterIds] } },
      });
}

export function readSkillEdges(skillIds: readonly string[], from: LibrarySource) {
  return from === "shared"
    ? getSkillPrerequisiteRows(toIdKey(skillIds))
    : from.query.skillPrerequisites.findMany({
        columns: { prerequisiteId: true, skillId: true },
        orderBy: { prerequisiteId: "asc" },
        where: { prerequisiteId: { in: [...skillIds] }, skillId: { in: [...skillIds] } },
      });
}

export function readSkillLevels(skillIds: readonly string[], from: LibrarySource) {
  return from === "shared"
    ? getSkillLevelRows(toIdKey(skillIds))
    : from.query.skills.findMany({
        columns: { cefrLevel: true, id: true, level: true },
        where: { id: { in: [...skillIds] } },
      });
}

export async function readSkillPrerequisiteMap(
  skillIds: readonly string[],
  from: LibrarySource,
): Promise<Map<string, string[]>> {
  const edges = skillIds.length === 0 ? [] : await readSkillEdges(skillIds, from);

  return new Map(
    [...Map.groupBy(edges, (edge) => edge.skillId)].map(([skillId, list]) => [
      skillId,
      list.map((edge) => edge.prerequisiteId),
    ]),
  );
}
