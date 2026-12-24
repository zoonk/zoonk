import { and } from "@zoonk/db";
import "server-only";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { spendSection } from "./_utils/mock-item-uses";
import { findOwnedMock } from "./_utils/owned-mock";

export type EndMockBreakResult = { status: "notFound" | "notOnBreak" | "started" | "unauthorized" };

export async function endMockBreak({ blockId }: { blockId: string }): Promise<EndMockBreakResult> {
  const found = await findOwnedMock(blockId);

  if (found.status !== "ready") {
    return found;
  }

  const { mock } = found.owned;
  const now = new Date();

  if (mock?.status !== "active" || mock.sectionStartedAt.getTime() <= now.getTime()) {
    return { status: "notOnBreak" };
  }

  const count = await writeLearnerChange({ userId: found.owned.userId }, async (tx) => {
    const updated = await tx.orm.public.MockExam.where((row) =>
      and(
        row.id.eq(mock.id),
        row.sectionIndex.eq(mock.sectionIndex),
        row.sectionStartedAt.eq(mock.sectionStartedAt),
        row.sectionStartedAt.gt(now),
        row.status.eq("active"),
      ),
    ).updateAndCount({ sectionStartedAt: now });

    if (updated) {
      await spendSection({
        conditions: mock.conditions,
        mockExamId: mock.id,
        now,
        section: mock.sectionIndex,
        tx,
        userId: mock.userId,
      });
    }

    return updated > 0 ? updated : unchanged(updated);
  });

  return { status: count === 0 ? "notOnBreak" : "started" };
}
