import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isConversationGoal } from "../../language/conversations/_utils/planned-unit-calls";
import { readBlockPayload } from "../../sessions/block-payload";
import { BALANCED_LANGUAGE_SOURCE } from "../plan-change-contract";

const MIN_UNIT_CALLS = 4;
const UNIT_CALL_OBSERVATION_DAYS = 14;

async function hasBalancedLanguageProposal(db: TransactionClient, goalId: string) {
  return Boolean(
    await db.planChange.findFirst({
      select: { id: true },
      where: { payload: { equals: BALANCED_LANGUAGE_SOURCE, path: ["source"] }, plan: { goalId } },
    }),
  );
}

export async function isBalancedLanguageDue({
  db,
  goal,
  now,
}: {
  db: TransactionClient;
  goal: Goal;
  now: Date;
}) {
  if (!isConversationGoal(goal) || (await hasBalancedLanguageProposal(db, goal.id))) {
    return false;
  }

  const blocks = await db.studySessionBlock.findMany({
    orderBy: { createdAt: "asc" },
    select: { createdAt: true, payload: true, status: true },
    where: {
      kind: "checkpoint",
      payload: { gt: 0, path: ["checkpoint", "unitCall", "minutes"] },
      session: { goalId: goal.id, userId: goal.userId },
    },
  });

  const cutoff = new Date(now.getTime() - UNIT_CALL_OBSERVATION_DAYS * MS_PER_DAY);
  const presented = new Map<string, boolean>();

  for (const block of blocks) {
    const { checkpoint, skippedAt } = readBlockPayload(block);

    if (checkpoint?.unitCall && block.createdAt >= cutoff && block.createdAt <= now) {
      presented.set(
        checkpoint.unitCall.chapterId,
        block.status === "skipped" && Boolean(skippedAt),
      );
    }
  }

  const first = blocks[0];
  const skips = [...presented.values()].filter(Boolean).length;

  return Boolean(
    first &&
    now.getTime() - first.createdAt.getTime() >= UNIT_CALL_OBSERVATION_DAYS * MS_PER_DAY &&
    presented.size >= MIN_UNIT_CALLS &&
    skips * 2 > presented.size,
  );
}
