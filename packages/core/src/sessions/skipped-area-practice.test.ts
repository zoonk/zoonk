import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { restorePathLessons } from "../learner/_utils/restore-path-lessons";
import { SESSION_NOW, dueSkillFixture, sessionGoalFixture } from "./_test-utils/session-goal";

async function speakingTakenOut() {
  const user = await userFixture();

  const { goal, plan, planItems, skills } = await sessionGoalFixture({
    goal: { kind: "exam", targetDate: new Date("2026-11-30T00:00:00Z") },
    lessons: 2,
    userId: user.id,
  });

  const [reading, speaking] = skills;

  await Promise.all([
    db
      .update(tables.plans)
      .set({
        graph: {
          skills: [
            {
              area: "Reading",
              lessons: 3,
              name: "Read",
              round: 0,
              skillId: reading?.id,
              weight: 1,
            },
            {
              area: "Speaking",
              lessons: 3,
              name: "Speak",
              round: 0,
              skillId: speaking?.id,
              weight: 1,
            },
          ],
        },
        settings: { skippedAreas: ["Speaking"] },
      })
      .where(eq(tables.plans.id, plan.id)),
    db
      .update(tables.planItems)
      .set({ skillId: reading?.id ?? null })
      .where(eq(tables.planItems.id, foundRow(planItems[0]).id)),
    db
      .update(tables.planItems)
      .set({
        completedAt: SESSION_NOW,
        lessonId: null,
        lessons: 3,
        skillId: speaking?.id ?? null,
        status: "testedOut",
      })
      .where(eq(tables.planItems.id, foundRow(planItems[1]).id)),
    ...skills.map((skill) => dueSkillFixture({ skillId: skill.id, userId: user.id })),
  ]);

  mockSession(user.id);

  return { goal, plan, speaking, speakingItem: planItems[1], user };
}

describe("a subject the learner took out of their plan", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps its lessons out after a miss on it", async () => {
    const { goal, plan, speaking, speakingItem } = await speakingTakenOut();

    await restorePathLessons({ goalId: goal.id, now: SESSION_NOW, skillIds: [speaking?.id ?? ""] });

    const [item, changes] = await Promise.all([
      db.query.planItems.findFirst({ where: { id: foundRow(speakingItem).id } }).then(foundRow),
      db.query.planChanges.findMany({ where: { kind: "relearn", planId: plan.id } }),
    ]);

    expect(item.status).toBe("testedOut");
    expect(changes).toStrictEqual([]);
  });
});
