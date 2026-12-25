import { examSkillGraphFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";

export async function saveExamGraph(placed: readonly { courseId: string; skillId: string }[]) {
  await examSkillGraphFixture({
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
