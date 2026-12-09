import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { findMockToFollow } from "./_utils/mock-misses";
import { parsePlanSettings } from "./path/plan-state";
import { replanPathAfterMock } from "./path/replan-path-after-mock";

/**
 * The latest mock the plan hasn't re-planned for: one finished before plans followed mocks, or one
 * whose move was refused when it finished.
 */
async function findMockToCatchUp({
  db = prisma,
  goal,
  now,
}: {
  db?: TransactionClient;
  goal: Pick<Goal, "id" | "kind">;
  now: Date;
}): Promise<{ id: string } | null> {
  if (goal.kind !== "exam") {
    return null;
  }

  const [plan, latest] = await Promise.all([
    db.plan.findUnique({ select: { settings: true }, where: { goalId: goal.id } }),
    findMockToFollow({ db, goalId: goal.id, now }),
  ]);

  return plan && latest && parsePlanSettings(plan.settings).mockReplan?.mockId !== latest.id
    ? latest
    : null;
}

export async function catchUpMockReplan({
  goalId,
  now = new Date(),
  userId,
}: {
  goalId: string;
  now?: Date;
  timeZone: string;
  userId: string;
}): Promise<void> {
  const goal = await prisma.goal.findFirst({
    select: { id: true, kind: true },
    where: { id: goalId, userId },
  });

  const latest = goal && (await findMockToCatchUp({ goal, now }));

  if (latest) {
    await replanPathAfterMock({ goalId, mockId: latest.id, now });
  }
}

export { replanPathAfterMock } from "./path/replan-path-after-mock";
