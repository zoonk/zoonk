import { db, eq, tables } from "@zoonk/db";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { attemptFixture, learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { blueprintStructure } from "../library/exams/_test-utils/exam-structure";
import { getPathGoalPreparation } from "./get-goal-preparation";

describe(getPathGoalPreparation, () => {
  it("weighs equal exam shares equally through the authenticated preparation capability", async () => {
    const [user, blueprint, math, ...languages] = await Promise.all([
      userFixture(),
      examBlueprintFixture({
        structure: blueprintStructure({
          subjects: ["Math", "Language"].map((name) => ({
            citation: { passage: "Exam subjects", sourceId: "notice" },
            name,
            questions: 20,
            topics: [],
            weight: 0.5,
          })),
        }),
      }),
      skillFixture(),
      skillFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      timezone: "UTC",
      userId: user.id,
    });

    const graphSkills = plannedSkills(
      [math, ...languages].map((entry, index) => ({
        ...entry,
        area: index === 0 ? "Math" : "Language",
        weight: 1,
      })),
    );

    const plan = await planFixture({ goalId: goal.id, graph: { skills: graphSkills } });

    const studiedAt = new Date(Date.now() - 60_000);

    await Promise.all([
      ...graphSkills.map((entry, position) =>
        planItemFixture({ planId: plan.id, position, skillId: entry.skillId }),
      ),
      attemptFixture({ answeredAt: studiedAt, skillId: math.id, userId: user.id }),
      learnerSkillFixture({
        difficulty: 5,
        lastReviewedAt: studiedAt,
        recallDays: 1,
        reps: 2,
        skillId: math.id,
        stability: 10,
        state: "learning",
        userId: user.id,
      }),
    ]);

    mockSession(user.id);
    const result = await getPathGoalPreparation(goal.id);

    expect(result.status).toBe("ready");

    if (result.status !== "ready") {
      throw new Error("The fixture's owned exam goal must have preparation");
    }

    const { sections, value } = result.preparation;

    expect(sections.map(({ weight }) => weight)).toStrictEqual([0.5, 0.5]);
    expect(sections[0]?.preparation).toBeGreaterThan(0);
    expect(sections[1]?.preparation).toBe(0);
    expect(value).toBeCloseTo((sections[0]?.preparation ?? 0) / 2);

    await db
      .update(tables.goals)
      .set({ examBlueprintId: null, kind: "language" })
      .where(eq(tables.goals.id, goal.id));

    const language = await getPathGoalPreparation(goal.id);

    expect(language.status).toBe("ready");

    if (language.status !== "ready") {
      throw new Error("The converted language goal must still have preparation");
    }

    expect(language.preparation.sections.map(({ weight }) => weight)).toStrictEqual([0.25, 0.75]);

    expect(language.preparation.value).toBeCloseTo(
      (language.preparation.sections[0]?.preparation ?? 0) / 4,
    );

    mockSession(null);

    await expect(getPathGoalPreparation(goal.id)).resolves.toStrictEqual({
      status: "unauthorized",
    });

    await signInLearner();

    await expect(getPathGoalPreparation(goal.id)).resolves.toStrictEqual({ status: "notFound" });
  });
});
