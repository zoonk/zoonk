import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { getGoalPath } from "./get-goal-plan";

describe("finishing a path", () => {
  it("counts known and studied lessons and waits for the phase challenge", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({ skills: [{ lessons: 2 }] }),
    ]);

    const { goal, plan } = await unplannedGoalFixture({ userId: user.id });
    await createGoalPath({ goalId: goal.id, graph: library.graph });
    mockSession(user.id);

    const [known, studied] = library.lessons;

    await prisma.$transaction([
      prisma.planItem.updateMany({
        data: { status: "testedOut" },
        where: { lessonId: known!.id, planId: plan.id },
      }),
      prisma.planItem.updateMany({
        data: { completedAt: new Date(), status: "done" },
        where: { lessonId: studied!.id, planId: plan.id },
      }),
    ]);

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { challengesLeft: 1, numbers: { known: 1, studied: 1, total: 2 }, state: null },
      status: "ready",
    });

    await prisma.planItem.updateMany({
      data: { completedAt: new Date(), status: "done" },
      where: { kind: "boss", planId: plan.id },
    });

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { challengesLeft: 0, numbers: { known: 1, studied: 1, total: 2 }, state: "finished" },
      status: "ready",
    });
  });
});
