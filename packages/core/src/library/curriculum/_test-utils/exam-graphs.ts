import { randomUUID } from "node:crypto";
import { type ExamBlueprint, db, tables } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { type PlanGraph } from "../../../plans/path/plan-state";

export async function examGraphFixture({
  blueprint,
  graph,
  primaryCourseId,
}: {
  blueprint: ExamBlueprint;
  graph: PlanGraph;
  primaryCourseId?: string;
}) {
  await db
    .insert(tables.examSkillGraphs)
    .values({
      examBlueprintId: blueprint.id,
      generatedAt: new Date(),
      graph,
      language: blueprint.language,
      model: "test",
      primaryCourseId,
      promptVersion: "test",
      runId: randomUUID(),
    });
}

export async function saveExamGraph(placed: readonly { courseId: string; skillId: string }[]) {
  await examGraphFixture({
    blueprint: await examBlueprintFixture({ language: "pt" }),
    graph: {
      skills: placed.map(({ courseId, skillId }) => ({
        area: "Matemática",
        courseIds: [courseId],
        lessons: 4,
        name: "Fixture skill",
        round: 0,
        skillId,
        topics: [],
        weight: 3,
      })),
    },
  });
}
