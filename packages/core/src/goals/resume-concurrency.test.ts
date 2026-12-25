import { AsyncLocalStorage } from "node:async_hooks";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, describe, expect, it, vi } from "vitest";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { getSession } from "../users/get-session";
import * as goalStatus from "./_utils/goal-status";
import { updatePathGoal } from "./update-path-goal";

const POOL_SIZE = 10;

describe(updatePathGoal, () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("resumes each plan when other learners' resumes fill the connection pool", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2020-09-28T12:00:00Z"));

    const library = await planLibraryFixture({ skills: [{ lessons: 4 }] });

    const goals = await Promise.all(
      Array.from({ length: POOL_SIZE }, async () => {
        const user = await userFixture();

        const { goal } = await unplannedGoalFixture({
          settings: { startDate: "2020-09-28" },
          timezone: "UTC",
          userId: user.id,
        });

        await createGoalPath({ goalId: goal.id, graph: library.graph });

        return db
          .update(tables.goals)
          .set({ status: "paused" })
          .where(eq(tables.goals.id, goal.id))
          .returning()
          .then(foundRow);
      }),
    );

    const viewer = new AsyncLocalStorage<string>();

    vi.mocked(getSession).mockImplementation(async () => {
      const userId = viewer.getStore();
      return userId ? ({ user: { id: userId } } as Awaited<ReturnType<typeof getSession>>) : null;
    });

    const admitted = Promise.withResolvers<null>();
    const checkLimit = goalStatus.findActiveGoalLimit;
    let holdingConnections = 0;

    // All ten transactions hold a connection before any checks the limit. The checks run real SQL.
    vi.spyOn(goalStatus, "findActiveGoalLimit").mockImplementation(async (request) => {
      if (request.db) {
        holdingConnections += 1;

        if (holdingConnections === POOL_SIZE) {
          admitted.resolve(null);
        }

        await admitted.promise;
      }

      return checkLimit(request);
    });

    vi.setSystemTime(new Date("2020-10-06T12:00:00Z"));

    const results = await Promise.allSettled(
      goals.map(({ id, userId }) =>
        viewer.run(userId, () => updatePathGoal({ goalId: id, input: { status: "active" } })),
      ),
    );

    expect(results).toMatchObject(
      goals.map(() => ({
        status: "fulfilled",
        value: { goal: { status: "active" }, status: "updated" },
      })),
    );

    await expect(
      db.$count(
        tables.goals,
        matching.goals({ id: { in: goals.map(({ id }) => id) }, status: "active" }),
      ),
    ).resolves.toBe(POOL_SIZE);
  });
});
