import { checkCoverage } from "@zoonk/ai/tasks/curriculum/coverage-check";
import { db, foundRow } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { addExamWords } from "./_test-utils/add-exam-words";
import { EGE, EGE_ROW, EGE_WORDS } from "./_test-utils/ege-exam";
import { placeStoredExamSkills } from "./place-stored-exam-skills";

/** A plan from before its exam had words, naming one of its subjects in other words. */
async function planInOtherWords(examBlueprintId: string) {
  const { id: userId } = await userFixture();
  const goal = await goalFixture({ examBlueprintId, kind: "exam", language: "en", userId });
  const vectors = crypto.randomUUID();

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: [
        {
          area: "Алгебра",
          lessons: 1,
          name: "Solve",
          round: 0,
          skillId: crypto.randomUUID(),
          topics: ["Логарифмы"],
        },
        {
          area: "Mathematical Methods",
          lessons: 1,
          name: "Use a vector",
          round: 0,
          skillId: vectors,
          topics: ["Векторы"],
        },
      ],
    },
    settings: {
      focusAreas: ["Mathematical Methods"],
      focusParts: [{ area: "Mathematical Methods", name: "Vectors", skillIds: [vectors] }],
      pastBasicsAreas: ["Mathematical Methods"],
    },
  });

  return { plan, userId };
}

describe("a plan whose subjects take the exam's own names", () => {
  it("keeps its focus on them when the exam gets its first words", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);
    const { plan } = await planInOtherWords(examBlueprintId);

    await addExamWords({ exam: EGE, examBlueprintId, language: "en", words: EGE_WORDS });

    await expect(db.query.plans.findFirst({ where: { id: plan.id } })).resolves.toMatchObject({
      graph: { skills: [{ area: "Algebra" }, { area: "Geometry" }] },
      settings: {
        focusAreas: ["Geometry"],
        focusParts: [{ area: "Geometry", name: "Vectors" }],
        pastBasicsAreas: ["Geometry"],
      },
    });
  });

  it("keeps its focus on them when a plan made before the words is placed", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);

    await addExamWords({ exam: EGE, examBlueprintId, language: "en", words: EGE_WORDS });

    const { plan, userId } = await planInOtherWords(examBlueprintId);

    const lesson = await planItemFixture({
      facts: { subject: { area: "Mathematical Methods", extra: false } },
      planId: plan.id,
      status: "done",
    });

    vi.mocked(checkCoverage).mockImplementation(
      async ({ skills }) =>
        ({
          data: {
            placements: skills.map(({ key, topics }) => ({
              area: topics?.includes("Векторы") ? "Geometry" : "Algebra",
              key,
              topics,
            })),
          },
        }) as unknown as Awaited<ReturnType<typeof checkCoverage>>,
    );

    await placeStoredExamSkills(
      { examBlueprintId, id: plan.id, language: "en", target: "plan" },
      userId,
    );

    await expect(db.query.plans.findFirst({ where: { id: plan.id } })).resolves.toMatchObject({
      graph: { skills: [{ area: "Algebra" }, { area: "Geometry" }] },
      settings: {
        focusAreas: ["Geometry"],
        focusParts: [{ area: "Geometry", name: "Vectors" }],
        pastBasicsAreas: ["Geometry"],
      },
      version: plan.version + 1,
    });

    await expect(
      db.query.planItems.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ facts: { subject: { area: "Geometry", extra: false } } });
  });
});
