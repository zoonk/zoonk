import { matching, tables } from "@zoonk/db";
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
    const updated = await tx
      .update(tables.mockExams)
      .set({ sectionStartedAt: now })
      .where(
        matching.mockExams({
          id: mock.id,
          sectionIndex: mock.sectionIndex,
          sectionStartedAt: { eq: mock.sectionStartedAt, gt: now },
          status: "active",
        }),
      );

    const started = updated.rowCount ?? 0;

    if (started) {
      await spendSection({
        conditions: mock.conditions,
        mockExamId: mock.id,
        now,
        section: mock.sectionIndex,
        tx,
        userId: mock.userId,
      });
    }

    return started > 0 ? started : unchanged(started);
  });

  return { status: count === 0 ? "notOnBreak" : "started" };
}
