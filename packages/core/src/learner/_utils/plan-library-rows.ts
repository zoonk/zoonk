import "server-only";
import { type TransactionClient, and, prisma, related } from "@zoonk/db";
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
  tx = prisma,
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
        : tx.orm.public.LessonSkill.where((row) => row.lessonId.in([...lessonIds]))
            .orderBy([(row) => row.createdAt.asc(), (row) => row.skillId.asc()])
            .select("lessonId", "skillId")
            .include("lesson", (rows) => rows.select("homeChapterId"))
            .all(),
    () =>
      chapterIds.length === 0
        ? []
        : tx.orm.public.ChapterLesson.where((row) => row.chapterId.in([...chapterIds]))
            .orderBy((row) => row.position.asc())
            .select("chapterId")
            .include("lesson", (rows) =>
              rows
                .select("id")
                .include("skills", (skills) =>
                  skills
                    .orderBy([(skill) => skill.createdAt.asc(), (skill) => skill.skillId.asc()])
                    .select("skillId"),
                ),
            )
            .all(),
  );

  return {
    chapterLessons: chapterLessons.map((row) => ({
      ...row,
      lesson: { skills: related(row.lesson).skills },
    })),
    lessonSkills: lessonSkills.map((row) => ({ ...row, lesson: related(row.lesson) })),
  };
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
      : prisma.orm.public.ChapterLesson.where((row) => row.chapterId.in([...chapterIds]))
          .orderBy((row) => row.position.asc())
          .select("chapterId", "lessonId")
          .all(),
  ]);

  const placedRows = await getLessonSkillRows(toIdKey(placements.map(({ lessonId }) => lessonId)));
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
    : from.orm.public.Chapter.where((row) => row.id.in([...chapterIds]))
        .select("id", "title")
        .all();
}

export function readSkillEdges(skillIds: readonly string[], from: LibrarySource) {
  return from === "shared"
    ? getSkillPrerequisiteRows(toIdKey(skillIds))
    : from.orm.public.SkillPrerequisite.where((row) =>
        and(row.prerequisiteId.in([...skillIds]), row.skillId.in([...skillIds])),
      )
        .select("prerequisiteId", "skillId")
        .all();
}

export function readSkillLevels(skillIds: readonly string[], from: LibrarySource) {
  return from === "shared"
    ? getSkillLevelRows(toIdKey(skillIds))
    : from.orm.public.Skill.where((row) => row.id.in([...skillIds]))
        .select("cefrLevel", "id", "level")
        .all();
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
