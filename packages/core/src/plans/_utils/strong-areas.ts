import "server-only";
import { prisma } from "@zoonk/db";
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

  const taught = await prisma.orm.public.LessonSkill.where((row) =>
    row.lessonId.in([...lessonArea.keys()]),
  )
    .select("lessonId", "skillId")
    .all();

  const skillArea = new Map([
    ...taught.flatMap((row) => {
      const area = lessonArea.get(row.lessonId);
      return area ? [[row.skillId, area] as const] : [];
    }),
    ...areaOf,
  ]);

  const answers = await prisma.orm.public.Attempt.where({ userId })
    .where((row) => row.skillId.in([...skillArea.keys()]))
    .groupBy("skillId", "isCorrect")
    .aggregate((aggregate) => ({ count: aggregate.count() }));

  const totals = answers.reduce((areas, row) => {
    const area = row.skillId ? skillArea.get(row.skillId) : undefined;

    if (!area) {
      return areas;
    }

    const total = areas.get(area) ?? { answered: 0, right: 0 };

    return areas.set(area, {
      answered: total.answered + row.count,
      right: total.right + (row.isCorrect ? row.count : 0),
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
