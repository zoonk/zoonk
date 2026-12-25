import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import { findWritingPrompts } from "../../essays/writing-supply";
import { type MockShape } from "../mock-contract";
import { listMockWrittenRequests } from "../written-parts";

export async function findMockWriting({
  goal,
  shape,
  structure,
  tx,
  userId,
}: {
  goal: Goal;
  shape: Pick<MockShape, "day" | "kind">;
  structure: ExamStructure | null;
  tx: TransactionClient;
  userId: string;
}) {
  const requests = listMockWrittenRequests({ shape, structure });

  if (requests.length === 0) {
    return { essays: [], status: "ready" as const };
  }

  const found = await findWritingPrompts({ goal, goalId: goal.id, requests, tx, userId });

  if (found.status === "missing") {
    return { status: "missing" as const };
  }

  let offset = 0;

  const essays = requests.flatMap(({ count, taskKey }) => {
    const items = found.itemIds.slice(offset, offset + count);
    offset += count;
    return items.map((itemId) => ({ itemId, taskKey }));
  });

  return { essays, status: "ready" as const };
}
