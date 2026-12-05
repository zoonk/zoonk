import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession, mockSessionFailure } from "../_test-utils/mock-session";
import { learnerGoalFixture } from "../learner/_test-utils/learner-goal";
import { mistakeListInputSchema } from "./contract";
import { countGoalMistakes } from "./count-goal-mistakes";
import { listCurrentUserMistakes } from "./list-current-user-mistakes";

const YESTERDAY = new Date("2026-10-14T12:00:00Z");

async function readCounts(goalId: string) {
  const notebook = await listCurrentUserMistakes(
    mistakeListInputSchema.parse({ goalId, limit: 1, status: "open" }),
  );

  const counted = await countDatabaseStatements(() => countGoalMistakes({ goalId }));

  if (notebook.status !== "ready" || counted.result.status !== "ready") {
    throw new Error("Expected the notebook and goal counts to be ready");
  }

  const { fixed, open } = counted.result;

  expect({ fixed, open }).toStrictEqual({
    fixed: notebook.counts.fixed,
    open: notebook.counts.open,
  });

  expect(counted.writes).toBe(0);

  return { fixed, open };
}

describe("goal mistake counts", () => {
  beforeEach(() => {
    freezeClock();
    vi.setSystemTime(new Date("2026-10-15T12:00:00Z"));
  });

  it("requires a session before reading the counts", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    mockSession(null);

    const result = await countDatabaseStatements(() => countGoalMistakes({ goalId: goal.id }));

    expect(result).toStrictEqual({ result: { status: "unauthorized" }, statements: 0, writes: 0 });

    const failure = new Error("session unavailable");
    mockSessionFailure(failure);

    await expect(countGoalMistakes({ goalId: goal.id })).rejects.toBe(failure);
  });

  it("hides another learner's goal", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);
    const goal = await goalFixture({ userId: owner.id });
    mockSession(other.id);

    await expect(countGoalMistakes({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("does not broaden an empty goal scope to all of the learner's mistakes", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    await mistakeFixture({ userId: user.id });
    mockSession(user.id);

    await expect(readCounts(goal.id)).resolves.toStrictEqual({ fixed: 0, open: 0 });
  });

  it("counts an open entry even when no practice material exists", async () => {
    const user = await userFixture();

    const { goal, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      phases: [1],
      userId: user.id,
    });

    await mistakeFixture({ createdAt: YESTERDAY, skillId: skills[0]?.id, userId: user.id });
    mockSession(user.id);

    await expect(readCounts(goal.id)).resolves.toStrictEqual({ fixed: 0, open: 1 });
  });

  it("keeps counts across local midnight, fixed ones apart, and excludes foreign and out-of-scope mistakes", async () => {
    vi.setSystemTime(new Date("2026-10-15T02:30:00Z"));

    const [user, other, elsewhere] = await Promise.all([
      userFixture(),
      userFixture(),
      skillFixture(),
    ]);

    const { goal, skills } = await learnerGoalFixture({ phases: [1], userId: user.id });

    await Promise.all([
      prisma.goal.update({ data: { timezone: "America/Sao_Paulo" }, where: { id: goal.id } }),
      mistakeFixture({
        createdAt: new Date("2026-10-14T02:59:59Z"),
        skillId: skills[0]?.id,
        userId: user.id,
      }),
      mistakeFixture({
        createdAt: new Date("2026-10-14T03:00:00Z"),
        skillId: skills[0]?.id,
        userId: user.id,
      }),
      mistakeFixture({
        createdAt: YESTERDAY,
        skillId: skills[0]?.id,
        status: "fixed",
        userId: user.id,
      }),
      mistakeFixture({ createdAt: YESTERDAY, skillId: skills[0]?.id, userId: other.id }),
      mistakeFixture({ createdAt: YESTERDAY, skillId: elsewhere.id, userId: user.id }),
    ]);

    mockSession(user.id);

    await expect(readCounts(goal.id)).resolves.toStrictEqual({ fixed: 1, open: 2 });

    vi.setSystemTime(new Date("2026-10-15T03:00:00Z"));

    await expect(readCounts(goal.id)).resolves.toStrictEqual({ fixed: 1, open: 2 });
  });

  it("leaves out a mock's misses until the mock finishes, as the notebook does", async () => {
    const user = await userFixture();

    const { goal, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      phases: [1],
      userId: user.id,
    });

    const skillId = skills[0]?.id ?? "";

    const [sitting, item] = await Promise.all([
      prisma.mockExam.create({
        data: { conditions: {}, sectionStartedAt: new Date(), userId: user.id },
      }),
      itemFixture({ mockOnly: true, skillId }),
    ]);

    const attempt = await attemptFixture({
      itemId: item.id,
      mockExamId: sitting.id,
      userId: user.id,
    });

    await mistakeFixture({
      attemptId: attempt.id,
      createdAt: YESTERDAY,
      itemId: item.id,
      skillId,
      userId: user.id,
    });

    mockSession(user.id);

    await expect(readCounts(goal.id)).resolves.toStrictEqual({ fixed: 0, open: 0 });

    await prisma.mockExam.update({
      data: { finishedAt: new Date(), status: "finished" },
      where: { id: sitting.id },
    });

    await expect(readCounts(goal.id)).resolves.toStrictEqual({ fixed: 0, open: 1 });
  });

  it("follows a merged plan skill to its survivor", async () => {
    const user = await userFixture();

    const { goal, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      phases: [1],
      userId: user.id,
    });

    const survivor = await skillFixture();

    await Promise.all([
      prisma.skill.update({ data: { mergedIntoId: survivor.id }, where: { id: skills[0]?.id } }),
      itemFixture({ content: choiceItemContent(), skillId: survivor.id }),
      mistakeFixture({ createdAt: YESTERDAY, skillId: survivor.id, userId: user.id }),
    ]);

    mockSession(user.id);

    await expect(readCounts(goal.id)).resolves.toStrictEqual({ fixed: 0, open: 1 });
  });

  it("includes the finer skill taught by a goal lesson", async () => {
    const user = await userFixture();

    const { goal, planItems } = await learnerGoalFixture({
      itemsPerSkill: 0,
      phases: [1],
      userId: user.id,
    });

    const [finer, lesson] = await Promise.all([skillFixture(), libraryLessonFixture()]);

    await Promise.all([
      lessonSkillFixture({ lessonId: lesson.id, skillId: finer.id }),
      prisma.planItem.update({ data: { lessonId: lesson.id }, where: { id: planItems[0]?.id } }),
      itemFixture({ content: choiceItemContent(), skillId: finer.id }),
      mistakeFixture({ createdAt: YESTERDAY, skillId: finer.id, userId: user.id }),
    ]);

    mockSession(user.id);

    await expect(readCounts(goal.id)).resolves.toStrictEqual({ fixed: 0, open: 1 });
  });
});
