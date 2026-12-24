import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { findOwnedGoal } from "../../_utils/owned-goal";
import { type TestOutResult } from "../get-test-out";
import { type TestOutCelebration, readTestOutView } from "./test-out-view";

/** Internal: `userId` must be the session's. */
export function findOwnSitting({
  goalId,
  testOutId,
  tx = prisma,
  userId,
}: {
  goalId: string;
  testOutId: string;
  tx?: TransactionClient;
  userId: string;
}) {
  return isUuid(testOutId)
    ? tx.orm.public.TestOut.where({ goalId, id: testOutId, userId }).first()
    : null;
}

/** The learner's goal, when the sitting is theirs, and a fresh read of the sitting's view. */
export async function readOwnTestOut({ goalId, testOutId }: { goalId: string; testOutId: string }) {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;

  if (!(await findOwnSitting({ goalId, testOutId, userId }))) {
    return { status: "notFound" as const };
  }

  const read = async (celebration?: TestOutCelebration | null): Promise<TestOutResult> => {
    const sitting = await findOwnSitting({ goalId, testOutId, userId });

    return sitting
      ? { status: "ready", testOut: await readTestOutView({ celebration, goal, sitting, userId }) }
      : { status: "notFound" };
  };

  return { goal, read, status: "ready" as const, userId };
}
