import { type TransactionClient, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { asAnotherRequest } from "@zoonk/testing/one-connection-per-transaction";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { MOCK_PROGRESS_SIZE } from "../view/_utils/mock-progress";
import { canReuseMockItems } from "./_utils/create-anytime-mock";
import { getMockOptions } from "./get-mock-options";
import { type MockResult } from "./mock-contract";

function observeLatestMockReads(observe: (client: TransactionClient) => () => void) {
  const restoreRoot = observe(db);
  const transaction = db.transaction.bind(db);

  const transactions = vi.spyOn(db, "transaction").mockImplementation((async (
    callback: Parameters<typeof db.transaction>[0],
    options: Parameters<typeof db.transaction>[1],
  ) =>
    transaction(async (client) => {
      /** The transaction's own reads are the ones to race, so the root's stop waiting. */
      restoreRoot();
      const restore = observe(client);

      try {
        return await callback(client);
      } finally {
        restore();
      }
    }, options)) as typeof db.transaction);

  return () => {
    transactions.mockRestore();
    restoreRoot();
  };
}

const RESULT: MockResult = {
  areas: [],
  blank: 0,
  calibration: null,
  coherence: null,
  correct: 1,
  irt: null,
  minutesUsed: 10,
  net: null,
  plannedMinutes: 10,
  preparation: null,
  previous: null,
  scoring: "raw",
  topics: [],
  total: 2,
  unansweredAtTimeout: 0,
};

describe(getMockOptions, () => {
  it("uses the chooser request instant for the rolling ten-sitting window", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "exam", userId: user.id });
    const now = new Date("2025-01-10T00:00:00Z");

    await db
      .insert(tables.mockExams)
      .values(
        Array.from({ length: 10 }, () => ({
          conditions: { purpose: "practice" },
          goalId: goal.id,
          sectionStartedAt: now,
          startedAt: now,
          status: "finished" as const,
          userId: user.id,
        })),
      );

    await expect(canReuseMockItems(db, user.id, now)).resolves.toBe(true);
  });

  it("keeps the latest mock's number when another mock completes between options reads", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "exam", timezone: "UTC", userId: user.id });
    const firstDate = new Date("2026-01-01T00:00:00Z");
    const secondDate = new Date("2026-01-02T00:00:00Z");

    await db
      .insert(tables.mockExams)
      .values({
        conditions: {},
        createdAt: firstDate,
        finishedAt: firstDate,
        goalId: goal.id,
        result: RESULT,
        sectionStartedAt: firstDate,
        status: "finished",
        userId: user.id,
      });

    const pending = foundRow(
      await db
        .insert(tables.mockExams)
        .values({
          conditions: {},
          createdAt: secondDate,
          goalId: goal.id,
          sectionStartedAt: secondDate,
          status: "active",
          userId: user.id,
        })
        .returning(),
    );

    mockSession(user.id);
    const completed = Promise.withResolvers<null>();

    const restore = observeLatestMockReads((client) => {
      const { mockExams } = client.query;
      const findMany = mockExams.findMany.bind(mockExams);
      const count = client.$count.bind(client);

      const newest = vi.spyOn(mockExams, "findMany").mockImplementation((async (
        args: Parameters<typeof findMany>[0],
      ) => {
        const rows = await findMany(args);

        if (args?.limit === MOCK_PROGRESS_SIZE) {
          try {
            await asAnotherRequest(() =>
              db
                .update(tables.mockExams)
                .set({
                  finishedAt: secondDate,
                  result: { ...RESULT, correct: 2 },
                  status: "finished",
                })
                .where(eq(tables.mockExams.id, pending.id))
                .returning()
                .then(foundRow),
            );
          } finally {
            completed.resolve(null);
          }
        }

        return rows;
      }) as unknown as typeof findMany);

      const numbering = vi.spyOn(client, "$count").mockImplementation((async (
        ...args: Parameters<typeof count>
      ) => {
        await completed.promise;
        return count(...args);
      }) as unknown as typeof count);

      return () => {
        newest.mockRestore();
        numbering.mockRestore();
      };
    });

    try {
      const response = await getMockOptions({ goalId: goal.id });

      expect(response.status).toBe("ready");

      expect(response.status === "ready" && response.view.lastMock).toMatchObject({
        correct: 1,
        finishedAt: firstDate.toISOString(),
        number: 1,
      });
    } finally {
      restore();
    }

    await expect(
      db.$count(tables.mockExams, matching.mockExams({ goalId: goal.id, status: "finished" })),
    ).resolves.toBe(2);

    const fresh = await getMockOptions({ goalId: goal.id });

    expect(fresh.status).toBe("ready");

    expect(fresh.status === "ready" && fresh.view.lastMock).toMatchObject({
      correct: 2,
      finishedAt: secondDate.toISOString(),
      number: 2,
    });
  });
});
