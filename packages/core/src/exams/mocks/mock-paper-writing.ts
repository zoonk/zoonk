import "server-only";
import { db } from "@zoonk/db";
import { followUpSchema } from "../../follow-ups/follow-up-contract";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { mockPaperKey, readMockSupplyRequest } from "./_utils/mock-supply-request";

export type MockPaperWriting =
  | { goalId: string; owed: boolean; paper: string | null; status: "ready" }
  | { status: "notFound" | "unauthorized" };

async function isPaperOwed({
  goalId,
  paper,
  userId,
}: {
  goalId: string;
  paper: string;
  userId: string;
}): Promise<boolean> {
  const ask = await db.query.followUps.findFirst({
    columns: { input: true, kind: true },
    where: { failedAt: { isNull: true }, key: goalId, kind: "prepareMockSupply", userId },
  });

  const owed = followUpSchema.safeParse(ask).data;
  return owed?.kind === "prepareMockSupply" && owed.input.paper === paper;
}

/**
 * The mock paper a learner asked to start. `owed` while the ask that writes it hasn't ended, so its run is starting or writing.
 * Uncached: a wait polls it until that run takes the paper.
 */
export async function getMockPaperWriting({
  goalId,
  source,
}: {
  goalId: string;
  source?: "latest" | "plan";
}): Promise<MockPaperWriting> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;
  const { planned, shape } = readMockSupplyRequest(goal.requestedMock);
  const paper = source === "plan" ? (planned ?? null) : shape && mockPaperKey(shape);

  return {
    goalId,
    owed: paper ? await isPaperOwed({ goalId, paper, userId }) : false,
    paper,
    status: "ready",
  };
}
