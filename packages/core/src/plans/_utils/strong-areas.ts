import "server-only";
import { asc, count, db, matching, tables } from "@zoonk/db";
import { getSkillArea } from "../path/graph-areas";
import { type PlanGraph } from "../path/plan-state";
import { type PlannerLesson } from "../path/plan-units";

const MIN_AREA_ANSWERS = 6;

const STRONG_ACCURACY = 0.85;

export async function loadStrongAreas({
  graph,
  lessons,
  userId,
}: {
  graph: PlanGraph;
  lessons: readonly PlannerLesson[];
  userId: string;
}): Promise<Set<string>> {
  const areaOf = new Map(graph.skills.map((skill) => [skill.skillId, getSkillArea(skill)]));

  const lessonArea = new Map(
    lessons.flatMap((lesson) => {
      const area = lesson.skillIds.map((skillId) => areaOf.get(skillId)).find(Boolean);
      return area ? [[lesson.lessonId, area] as const] : [];
    }),
  );

  const taught = await db.query.lessonSkills.findMany({
    columns: { lessonId: true, skillId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.lessonId)],
    where: { lessonId: { in: [...lessonArea.keys()] } },
  });

  const skillArea = new Map([
    ...taught.flatMap((row) => {
      const area = lessonArea.get(row.lessonId);
      return area ? [[row.skillId, area] as const] : [];
    }),
    ...areaOf,
  ]);

  const answers = await db
    .select({
      isCorrect: tables.attempts.isCorrect,
      skillId: tables.attempts.skillId,
      total: count(),
    })
    .from(tables.attempts)
    .where(matching.attempts({ skillId: { in: [...skillArea.keys()] }, userId }))
    .groupBy(tables.attempts.skillId, tables.attempts.isCorrect);

  const totals = answers.reduce((areas, row) => {
    const area = row.skillId ? skillArea.get(row.skillId) : undefined;

    if (!area) {
      return areas;
    }

    const total = areas.get(area) ?? { answered: 0, right: 0 };

    return areas.set(area, {
      answered: total.answered + row.total,
      right: total.right + (row.isCorrect ? row.total : 0),
    });
  }, new Map<string, { answered: number; right: number }>());

  return new Set(
    [...totals]
      .filter(
        ([, total]) =>
          total.answered >= MIN_AREA_ANSWERS && total.right / total.answered >= STRONG_ACCURACY,
      )
      .map(([area]) => area),
  );
}
