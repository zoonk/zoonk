import { type SkillTest, type TransactionClient, eq, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";

/** Enough to press the button that failed again, however late it was. */
const LEAST_LEFT_MS = MS_PER_MINUTE;

export function timeLeftMs({ dueAt, pausedAt }: Pick<SkillTest, "dueAt" | "pausedAt">): number {
  return pausedAt ? Math.max(LEAST_LEFT_MS, dueAt.getTime() - pausedAt.getTime()) : 0;
}

/** The clock goes on with what was left. Caller must hold the learner's lock. */
export async function resumeClock(
  tx: TransactionClient,
  sitting: Pick<SkillTest, "dueAt" | "id" | "pausedAt">,
) {
  if (sitting.pausedAt) {
    await tx
      .update(tables.skillTests)
      .set({ dueAt: new Date(Date.now() + timeLeftMs(sitting)), pausedAt: null })
      .where(eq(tables.skillTests.id, sitting.id));
  }
}
