import "server-only";
import { type TransactionClient, db, eq, matching, sql, tables } from "@zoonk/db";
import { readStoredMockResult } from "../../exams/mocks/mock-contract";
import { findMockToFollow, getMockMissesSince } from "../_utils/mock-misses";
import { refreshGoalPath } from "../refresh-goal-path";
import { selectPathRelearning } from "./relearn-path";
import { listTopicsMovedAhead } from "./topics-moved";

/**
 * Skills missed in this mock and in every one finished since the last mock the plan followed: a
 * replan owed for an earlier mock may run only after a later one finished, and follows the latest.
 * A question left blank has no evidence: that's a matter of time, not a miss.
 */
async function loadMissedSkillIds({
  followedId,
  goalId,
  mockId,
  now,
}: {
  followedId: string | null;
  goalId: string;
  mockId: string;
  now: Date;
}): Promise<string[]> {
  const followed = followedId
    ? await db.query.mockExams.findFirst({
        columns: { finishedAt: true },
        where: { id: followedId },
      })
    : null;

  const since = followed?.finishedAt ?? getMockMissesSince(now);

  const attempts = await db
    .selectDistinct({ skillId: tables.attempts.skillId })
    .from(tables.attempts)
    .where(
      matching.attempts({
        OR: [
          { mockExamId: mockId },
          { mockExam: { finishedAt: { gt: since }, goalId, status: "finished" } },
        ],
        evidence: { isNotNull: true },
        isCorrect: false,
        skillId: { isNotNull: true },
      }),
    );

  return attempts.flatMap(({ skillId }) => skillId ?? []);
}

/** Named as the result names them, for its line on what now comes sooner. */
async function saveMovedTopics(
  tx: TransactionClient,
  { mockId, skillIds }: { mockId: string; skillIds: readonly string[] },
) {
  const mock = await tx.query.mockExams.findFirst({
    columns: { result: true },
    where: { id: mockId },
  });

  const topics = readStoredMockResult(mock?.result)?.topics ?? [];

  const movedTopics = skillIds.flatMap(
    (skillId) => topics.find((topic) => topic.skillId === skillId)?.name ?? [],
  );

  if (movedTopics.length > 0) {
    await tx
      .update(tables.mockExams)
      .set({ result: sql`${tables.mockExams.result} || ${JSON.stringify({ movedTopics })}::jsonb` })
      .where(eq(tables.mockExams.id, mockId));
  }
}

export async function replanPathAfterMock({
  goalId,
  mockId,
  now = new Date(),
}: {
  goalId: string;
  mockId: string;
  now?: Date;
}) {
  return refreshGoalPath({
    goalId,
    now,
    selectUpdate: async (context) => {
      const latest = await findMockToFollow({ goalId, now });

      if (
        context.goal.kind !== "exam" ||
        latest?.id !== mockId ||
        context.state.settings.mockReplan?.mockId === mockId
      ) {
        return null;
      }

      const state = {
        ...context.state,
        settings: { ...context.state.settings, mockReplan: { applied: true, mockId } },
      };

      const skillIds = await loadMissedSkillIds({
        followedId: context.state.settings.mockReplan?.mockId ?? null,
        goalId,
        mockId,
        now,
      });

      const restored = await selectPathRelearning({ context, skillIds, state });

      return {
        ...(restored ?? { state }),
        write: (tx, { built }) =>
          saveMovedTopics(tx, {
            mockId,
            skillIds: listTopicsMovedAhead({ after: built.items, before: context.items, skillIds }),
          }),
      };
    },
  });
}
