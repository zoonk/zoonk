import { prisma } from "@zoonk/db";
import { unplannedCheckpointFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { markLearnerChanged } from "../learner/_utils/mark-learner-changed";
import { admitPlanLessons, createPlanGenerationManifest } from "../lookahead/speculative-lessons";
import { SESSION_NOW } from "../sessions/_test-utils/session-goal";
import { createGoalPath } from "./create-goal-plan";
import { buildPath } from "./path/build-path";

vi.mock("./path/build-path", { spy: true });

async function savedPlan() {
  const user = await userFixture();
  const fixture = await unplannedCheckpointFixture({ userId: user.id });
  mockSession(user.id);
  await createGoalPath({ goalId: fixture.goal.id, graph: fixture.graph });
  vi.mocked(buildPath).mockClear();
  return { ...fixture, user };
}

describe("row-5 callers read their saved artifacts", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("an admitted child checks its selected lesson without a plan build", async () => {
    const { goal, lessons, user } = await savedPlan();
    const lessonIds = lessons.map((lesson) => lesson.id);
    const manifest = await createPlanGenerationManifest({ goalId: goal.id, lessonIds });

    await prisma.$transaction(async (tx) => {
      await markLearnerChanged(tx, { planInputs: true, userId: user.id });
      await tx.goal.update({ data: { displayName: "Edited goal" }, where: { id: goal.id } });
    });

    const admitted = await admitPlanLessons({ goalId: goal.id, lessonIds, manifest });

    expect(admitted).toStrictEqual(lessonIds);
    expect(buildPath).toHaveBeenCalledTimes(0);
  });
});
