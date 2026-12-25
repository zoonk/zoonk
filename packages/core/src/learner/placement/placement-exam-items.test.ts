import { db, eq, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { pickPlacementItemSkills } from "../../lookahead/placement-item-skills";
import { askPlacement } from "../_test-utils/exam-test-goal";
import { loadSkillEvidence } from "../_utils/load-skill-claims";
import { applyPlacement } from "./_utils/apply-placement";
import { answerPlacementQuestion } from "./answer-placement-question";

async function examGoalFixture() {
  const [user, skill, blueprint] = await Promise.all([
    userFixture(),
    skillFixture({ name: `Read a text ${crypto.randomUUID()}` }),
    examBlueprintFixture({ name: "Concurso da Câmara" }),
  ]);

  const goal = await goalFixture({ examBlueprintId: blueprint.id, kind: "exam", userId: user.id });

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: [
        {
          area: "Reading",
          lessons: 1,
          name: skill.name,
          round: 0,
          skillId: skill.id,
          weight: null,
        },
      ],
    },
  });

  const [general] = await Promise.all([
    itemFixture({ content: choiceItemContent("A bus timetable?"), skillId: skill.id }),
    planItemFixture({ planId: plan.id, position: 0, skillId: skill.id, stage: 1 }),
  ]);

  mockSession(user.id);
  return { blueprint, general, goal, skill, user };
}

function graphSkill(area: string, skill: { id: string; name: string }) {
  return { area, lessons: 1, name: skill.name, round: 0, skillId: skill.id, weight: null };
}

function readPlacement(goalId: string) {
  return askPlacement(goalId);
}

function examItemFixture({ blueprintId, skillId }: { blueprintId: string; skillId: string }) {
  return itemFixture({
    content: choiceItemContent("In the exam's own style?"),
    examBlueprintId: blueprintId,
    skillId,
  });
}

describe("placement questions for an exam goal", () => {
  it("keeps written skills out of question writing, placement picks, and objective evidence", async () => {
    const { blueprint, goal, skill: objective, user } = await examGoalFixture();
    const written = await skillFixture({ name: "Support an argument" });
    const writtenArea = "Written response";

    await Promise.all([
      db
        .update(tables.examBlueprints)
        .set({
          structure: {
            formats: [
              {
                citation: { passage: "Write an answer", sourceId: "notice" },
                description: writtenArea,
                kind: "essay",
                options: null,
              },
            ],
            mock: null,
            rules: [],
            subjects: [],
          },
        })
        .where(eq(tables.examBlueprints.id, blueprint.id)),
      db
        .update(tables.plans)
        .set({
          graph: {
            skills: [
              graphSkill("Redação Oficial", objective),
              { ...graphSkill(writtenArea, written), outcome: true },
            ],
          },
        })
        .where(eq(tables.plans.goalId, goal.id)),
    ]);

    const needs = await pickPlacementItemSkills({
      goalId: goal.id,
      skillIds: [written.id, objective.id],
    });

    expect(needs.skills.map(({ id }) => id)).toStrictEqual([objective.id]);

    const [wrongBankItem] = await Promise.all([
      examItemFixture({ blueprintId: blueprint.id, skillId: written.id }),
      examItemFixture({ blueprintId: blueprint.id, skillId: objective.id }),
    ]);

    await expect(
      answerPlacementQuestion({
        goalId: goal.id,
        input: {
          answer: { selectedIndex: 0 },
          durationMs: 1000,
          itemId: wrongBankItem.id,
          timeZone: "UTC",
        },
      }),
    ).resolves.toStrictEqual({ status: "invalidItem" });

    const date = new Date("2026-11-20");

    await db
      .insert(tables.attempts)
      .values(
        Array.from({ length: 3 }, () => ({
          answer: { pick: 0 },
          durationMs: 5000,
          fromLesson: false,
          hour: 12,
          isCorrect: true,
          isPlacement: true,
          itemId: wrongBankItem.id,
          localDate: date,
          skillId: written.id,
          userId: user.id,
          weekday: date.getUTCDay(),
        })),
      );

    const evidence = await loadSkillEvidence({
      goalId: goal.id,
      skillIds: [written.id],
      userId: user.id,
    });

    expect(evidence.claims.has(written.id)).toBe(false);
    expect(evidence.known.has(written.id)).toBe(false);

    const placed = await applyPlacement({
      goalId: goal.id,
      now: new Date(),
      timeZone: "UTC",
      userId: user.id,
    });

    expect(placed.state.knownSkillIds).not.toContain(written.id);
    expect(placed.testedOutPlanItemIds).toStrictEqual([]);
  });

  it("asks a general question while placement generation is still running", async () => {
    const { blueprint, general, goal, skill } = await examGoalFixture();

    await expect(readPlacement(goal.id)).resolves.toMatchObject({
      next: { itemId: general.id },
      status: "asking",
    });

    const exam = await examItemFixture({ blueprintId: blueprint.id, skillId: skill.id });

    await expect(readPlacement(goal.id)).resolves.toMatchObject({ next: { itemId: general.id } });

    await db.delete(tables.items).where(eq(tables.items.id, general.id));

    await expect(readPlacement(goal.id)).resolves.toMatchObject({ next: { itemId: exam.id } });
  });

  it("asks the general question when writing ended without the exam's", async () => {
    const { general, goal } = await examGoalFixture();

    await db
      .update(tables.plans)
      .set({ placementPreparedAt: new Date() })
      .where(eq(tables.plans.goalId, goal.id));

    await expect(readPlacement(goal.id)).resolves.toMatchObject({
      next: { itemId: general.id },
      status: "asking",
    });
  });

  it("asks the subject worth most of the exam first, wherever the plan puts it", async () => {
    const [user, civil, ethics] = await Promise.all([
      userFixture(),
      skillFixture({ name: `Contratos ${crypto.randomUUID()}` }),
      skillFixture({ name: `Impedimentos ${crypto.randomUUID()}` }),
    ]);

    const citation = { passage: "passage", sourceId: "source" };

    const subject = (name: string) => ({
      citation,
      name,
      questions: null,
      topics: [],
      weight: null,
    });

    const blueprint = await examBlueprintFixture({
      name: "OAB",
      structure: {
        formats: [
          { citation, description: "Múltipla escolha", kind: "multipleChoice", options: null },
        ],
        mock: null,
        pastQuestions: {
          checkedAt: new Date().toISOString(),
          edition: null,
          source: { title: null, url: "https://example.com/oab" },
          subjects: [
            { name: "Direito Civil", questions: 6 },
            { name: "Ética Profissional", questions: 8 },
          ],
        },
        rules: [],
        subjects: [subject("Direito Civil"), subject("Ética Profissional")],
      },
    });

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      userId: user.id,
    });

    const plan = await planFixture({
      goalId: goal.id,
      graph: {
        skills: [graphSkill("Direito Civil", civil), graphSkill("Ética Profissional", ethics)],
      },
      placementPreparedAt: new Date(),
    });

    const [ethicsItem] = await Promise.all([
      examItemFixture({ blueprintId: blueprint.id, skillId: ethics.id }),
      examItemFixture({ blueprintId: blueprint.id, skillId: civil.id }),
      planItemFixture({ planId: plan.id, position: 0, skillId: civil.id, stage: 1 }),
      planItemFixture({ planId: plan.id, position: 1, skillId: ethics.id, stage: 1 }),
    ]);

    mockSession(user.id);

    await expect(readPlacement(goal.id)).resolves.toMatchObject({
      next: { itemId: ethicsItem.id },
    });
  });

  it("accepts a general multiple-choice question for a true-or-false exam", async () => {
    const { blueprint, general, goal } = await examGoalFixture();

    await db
      .update(tables.examBlueprints)
      .set({
        structure: {
          formats: [
            {
              citation: { passage: "Certo ou errado", sourceId: "notice" },
              description: "Certo ou errado",
              kind: "trueFalse",
              options: null,
            },
          ],
          mock: null,
          rules: [],
          subjects: [],
        },
      })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    await expect(readPlacement(goal.id)).resolves.toMatchObject({
      next: { format: "multipleChoice", itemId: general.id },
    });
  });
});
